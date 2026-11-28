import {
  BadRequestException,
  FileTypeValidator,
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { posix } from 'node:path';
import { Repository } from 'typeorm';
import { Open } from 'unzipper';
import type { CentralDirectory, File as ZipFile } from 'unzipper';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { WallpaperRequestDto } from '../dtos/request/wallpaper-request.dto';
import { WallpaperResponseDto } from '../dtos/response/wallpaper-response.dto';
import { Wallpaper } from '../entity/wallpaper.entity';

export const WALLPAPER_IMPORT_LIMITS = {
  zipBytes: 500 * 1024 * 1024,
  imageBytes: 5 * 1024 * 1024,
  totalImageBytes: 250 * 1024 * 1024,
  images: 100,
  entries: 1000,
} as const;

type ZipWallpaper = {
  entry: ZipFile;
  title: string;
  category: string;
};

@Injectable()
export class WallpapersService {
  private readonly logger = new Logger(WallpapersService.name);
  private readonly imageValidator = new FileTypeValidator({
    fileType: /^image\/(jpeg|png|webp)$/,
  });

  constructor(
    @InjectRepository(Wallpaper)
    private readonly wallpapersRepository: Repository<Wallpaper>,
    private readonly cloudinaryService: CloudinaryService,
  ) { }

  async create(file: { buffer: Buffer }) {
    const images = await this.readArchive(file.buffer);
    const imported: WallpaperResponseDto[] = [];
    const failed: { file: string; message: string; imagePublicId?: string }[] =
      [];
    const readBudget = { bytes: 0 };

    for (const image of images) {
      let imagePublicId: string | undefined;

      try {
        const buffer = await this.readImage(image.entry, readBudget);
        const validImage = await this.imageValidator.isValid({
          buffer,
          size: buffer.length,
          mimetype: '',
        });

        if (!validImage) {
          throw new BadRequestException(
            'O arquivo não é uma imagem JPEG, PNG ou WebP válida.',
          );
        }

        const uploaded = await this.cloudinaryService.uploadImage({ buffer });
        imagePublicId = uploaded.imagePublicId;

        const wallpaper = this.wallpapersRepository.create({
          title: image.title,
          category: image.category,
          keywords: `${image.title} ${image.category}`.toLowerCase(),
          imageUrl: uploaded.imageUrl,
          imagePublicId,
          thumbnailUrl: this.cloudinaryService.getThumbnailUrl(imagePublicId),
          isFeatured: false,
        });
        const saved = await this.wallpapersRepository.save(wallpaper);
        imported.push(new WallpaperResponseDto(saved));
      } catch (error) {
        let cleanupFailed = false;

        if (imagePublicId) {
          try {
            await this.cloudinaryService.deleteImage(imagePublicId);
          } catch (cleanupError) {
            cleanupFailed = true;
            this.logger.error(
              'Não foi possível remover do Cloudinary a imagem que falhou ao salvar.',
              cleanupError instanceof Error ? cleanupError.stack : undefined,
            );
          }
        }

        const message =
          error instanceof HttpException
            ? error.message
            : 'Não foi possível salvar este wallpaper.';

        if (!(error instanceof HttpException)) {
          this.logger.error(
            'Falha ao importar wallpaper.',
            error instanceof Error ? error.stack : undefined,
          );
        }

        failed.push({
          file: image.entry.path,
          imagePublicId: cleanupFailed ? imagePublicId : undefined,
          message: cleanupFailed
            ? `${message} A imagem enviada ao Cloudinary precisa ser removida manualmente.`
            : message,
        });
      }
    }

    return { total: images.length, imported, failed };
  }

  private async readArchive(buffer: Buffer): Promise<ZipWallpaper[]> {
    if (!buffer.length) {
      throw new BadRequestException('Envie um arquivo ZIP com as imagens.');
    }

    if (buffer.length > WALLPAPER_IMPORT_LIMITS.zipBytes) {
      throw new PayloadTooLargeException('O ZIP deve ter no máximo 500 MB.');
    }

    let archive: CentralDirectory;

    try {
      archive = await Open.buffer(buffer);
    } catch {
      throw new BadRequestException(
        'O arquivo ZIP está inválido ou corrompido.',
      );
    }

    if (archive.files.length > WALLPAPER_IMPORT_LIMITS.entries) {
      throw new BadRequestException('O ZIP contém arquivos ou pastas demais.');
    }

    const images: ZipWallpaper[] = [];
    const paths = new Set<string>();
    let totalImageBytes = 0;

    for (const entry of archive.files) {
      const path = entry.path.replace(/\\/g, '/');
      const parts = path.split('/');
      const filename = posix.basename(path);

      if (
        entry.type === 'Directory' ||
        parts.includes('__MACOSX') ||
        filename === '.DS_Store' ||
        filename.startsWith('._')
      ) {
        continue;
      }

      if (
        posix.isAbsolute(path) ||
        /^[a-zA-Z]:/.test(path) ||
        parts.some(
          (part) =>
            !part || part === '..' || part === '.' || part.includes('\0'),
        ) ||
        (parts.length !== 2 && parts.length !== 3)
      ) {
        throw new BadRequestException(
          'Use a estrutura Wallpapers/categoria/imagem dentro do ZIP.',
        );
      }

      if (paths.has(path)) {
        throw new BadRequestException(
          `O caminho ${path} aparece mais de uma vez no ZIP.`,
        );
      }
      paths.add(path);

      const unixFileType = (entry.externalFileAttributes >>> 16) & 0o170000;
      if ((entry.flags & 1) !== 0 || unixFileType === 0o120000) {
        throw new BadRequestException(
          'O ZIP não pode conter arquivos criptografados ou links simbólicos.',
        );
      }

      const extension = posix.extname(filename).toLowerCase();
      if (!['.jpg', '.jpeg', '.png', '.webp'].includes(extension)) {
        throw new BadRequestException(
          `O arquivo ${filename} deve ser JPEG, PNG ou WebP.`,
        );
      }

      if (
        !Number.isSafeInteger(entry.uncompressedSize) ||
        entry.uncompressedSize <= 0
      ) {
        throw new BadRequestException(
          `A imagem ${filename} está vazia ou inválida.`,
        );
      }

      if (entry.uncompressedSize > WALLPAPER_IMPORT_LIMITS.imageBytes) {
        throw new PayloadTooLargeException(
          `A imagem ${filename} deve ter no máximo 5 MB.`,
        );
      }

      totalImageBytes += entry.uncompressedSize;
      if (totalImageBytes > WALLPAPER_IMPORT_LIMITS.totalImageBytes) {
        throw new PayloadTooLargeException(
          'As imagens descompactadas devem somar no máximo 250 MB.',
        );
      }

      const title = posix
        .parse(filename)
        .name.replace(/-+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const category = parts[parts.length - 2].trim();

      if (!title || !category || title.length > 255 || category.length > 255) {
        throw new BadRequestException(
          'Título e categoria devem ter entre 1 e 255 caracteres.',
        );
      }

      images.push({ entry, title, category });
      if (images.length > WALLPAPER_IMPORT_LIMITS.images) {
        throw new BadRequestException('Envie no máximo 100 imagens por ZIP.');
      }
    }

    if (!images.length) {
      throw new BadRequestException(
        'O ZIP não contém imagens organizadas por categoria.',
      );
    }

    return images;
  }

  private async readImage(
    entry: ZipFile,
    readBudget: { bytes: number },
  ): Promise<Buffer> {
    if (readBudget.bytes >= WALLPAPER_IMPORT_LIMITS.totalImageBytes) {
      throw new PayloadTooLargeException(
        'O limite de imagens descompactadas foi atingido.',
      );
    }

    const chunks: Buffer[] = [];
    let imageBytes = 0;

    // O limite também é conferido durante a leitura, pois os tamanhos do ZIP podem ser falsificados.
    for await (const chunk of entry.stream() as AsyncIterable<Buffer>) {
      imageBytes += chunk.length;
      readBudget.bytes += chunk.length;

      if (
        imageBytes > WALLPAPER_IMPORT_LIMITS.imageBytes ||
        readBudget.bytes > WALLPAPER_IMPORT_LIMITS.totalImageBytes
      ) {
        throw new PayloadTooLargeException(
          'A imagem ultrapassou o limite permitido ao descompactar.',
        );
      }

      chunks.push(chunk);
    }

    if (imageBytes !== entry.uncompressedSize) {
      throw new BadRequestException(
        'O tamanho da imagem não corresponde ao declarado no ZIP.',
      );
    }

    return Buffer.concat(chunks);
  }

  async findAll(): Promise<WallpaperResponseDto[]> {
    const wallpapers = await this.wallpapersRepository.find();
    return wallpapers.map((wallpaper) => new WallpaperResponseDto(wallpaper));
  }

  async findOne(id: string): Promise<WallpaperResponseDto> {
    const wallpaper = await this.wallpapersRepository.findOneBy({ id });

    if (!wallpaper) {
      throw new NotFoundException('Wallpaper não encontrado.');
    }

    return new WallpaperResponseDto(wallpaper);
  }

  update(id: string, updateWallpaperDto: Partial<WallpaperRequestDto>) {
    return `This action updates a #${id} wallpaper`;
  }

  async remove(id: string): Promise<string> {
    const result = await this.wallpapersRepository.delete(id);

    if (result.affected !== 1) {
      throw new NotFoundException('Wallpaper não encontrado.');
    }

    return 'Deletado';
  }
}
