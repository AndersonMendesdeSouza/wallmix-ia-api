import {
  BadRequestException,
  FileTypeValidator,
  InternalServerErrorException,
  Logger,
  PayloadTooLargeException,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { jest } from '@jest/globals';
import { getRepositoryToken } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CloudinaryService } from '../cloudinary/cloudinary.service';
import { Wallpaper } from '../entity/wallpaper.entity';
import { WallpapersService } from './wallpapers.service';

function readZip(name: string) {
  return {
    buffer: readFileSync(join(process.cwd(), 'test/fixtures/wallpapers', name)),
  };
}

describe('WallpapersService - importação de ZIP', () => {
  let service: WallpapersService;
  const repository = {
    create: jest.fn((fields: Partial<Wallpaper>) =>
      Object.assign(new Wallpaper(), fields),
    ),
    save: jest.fn((wallpaper: Wallpaper) =>
      Promise.resolve(
        Object.assign(wallpaper, {
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      ),
    ),
  };
  const cloudinaryService = {
    uploadImage: jest.fn(() =>
      Promise.resolve({
        imageUrl: 'https://example.com/wallpaper.png',
        imagePublicId: 'wallmix/wallpapers/test',
      }),
    ),
    getThumbnailUrl: jest.fn(() => 'https://example.com/thumbnail.png'),
    deleteImage: jest.fn(() => Promise.resolve({ result: 'ok' })),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    jest.spyOn(FileTypeValidator.prototype, 'isValid').mockResolvedValue(true);
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const module = await Test.createTestingModule({
      providers: [
        WallpapersService,
        { provide: getRepositoryToken(Wallpaper), useValue: repository },
        { provide: CloudinaryService, useValue: cloudinaryService },
      ],
    }).compile();

    service = module.get(WallpapersService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('extrai títulos e categorias, ignora metadados do macOS e salva as referências do Cloudinary', async () => {
    const result = await service.create(readZip('valid.zip'));

    expect(result.total).toBe(3);
    expect(result.failed).toEqual([]);
    expect(
      result.imported.map(({ title, category }) => ({ title, category })),
    ).toEqual([
      { title: 'Carro vermelho', category: 'carros' },
      { title: 'moto azul', category: 'motos' },
      { title: 'samurai na chuva', category: 'animes' },
    ]);
    expect(repository.save).toHaveBeenCalledTimes(3);
    expect(result.imported[0]).toMatchObject({
      keywords: 'carro vermelho carros',
      imageUrl: 'https://example.com/wallpaper.png',
      imagePublicId: 'wallmix/wallpapers/test',
      thumbnailUrl: 'https://example.com/thumbnail.png',
      isFeatured: false,
    });
  });

  it('aceita as pastas de categorias diretamente na raiz do ZIP', async () => {
    const result = await service.create(readZip('without-root.zip'));

    expect(result.imported[0]).toMatchObject({
      title: 'moto azul',
      category: 'motos',
    });
    expect(result.failed).toEqual([]);
  });

  it('rejeita um arquivo que não é ZIP antes de enviar imagens', async () => {
    await expect(
      service.create({ buffer: Buffer.from('invalid zip') }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
  });

  it('rejeita um ZIP sem imagens', async () => {
    await expect(service.create(readZip('empty.zip'))).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
  });

  it.each(['traversal.zip', 'root-image.zip', 'symlink.zip'])(
    'rejeita estrutura ou caminho inválido em %s antes de enviar imagens',
    async (fixture) => {
      await expect(service.create(readZip(fixture))).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
    },
  );

  it('rejeita uma imagem acima do limite mesmo dentro de um ZIP pequeno', async () => {
    await expect(
      service.create(readZip('oversized-image.zip')),
    ).rejects.toBeInstanceOf(PayloadTooLargeException);
    expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
  });

  it('rejeita um ZIP acima da quantidade permitida de imagens', async () => {
    await expect(
      service.create(readZip('too-many-images.zip')),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
  });

  it('registra falha de conteúdo inválido sem enviar nem salvar a imagem', async () => {
    jest.spyOn(FileTypeValidator.prototype, 'isValid').mockResolvedValue(false);

    const result = await service.create(readZip('invalid-image.zip'));

    expect(result.imported).toEqual([]);
    expect(result.failed).toHaveLength(1);
    expect(cloudinaryService.uploadImage).not.toHaveBeenCalled();
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('continua com as próximas imagens quando um upload falha', async () => {
    cloudinaryService.uploadImage.mockRejectedValueOnce(
      new InternalServerErrorException('Erro ao enviar imagem ao Cloudinary'),
    );

    const result = await service.create(readZip('valid.zip'));

    expect(result.imported).toHaveLength(2);
    expect(result.failed).toHaveLength(1);
    expect(repository.save).toHaveBeenCalledTimes(2);
    expect(cloudinaryService.deleteImage).not.toHaveBeenCalled();
  });

  it('remove somente a imagem recém-enviada quando a gravação no banco falha', async () => {
    repository.save.mockRejectedValueOnce(new Error('Database unavailable'));

    const result = await service.create(readZip('valid.zip'));

    expect(result.imported).toHaveLength(2);
    expect(result.failed).toHaveLength(1);
    expect(cloudinaryService.deleteImage).toHaveBeenCalledTimes(1);
    expect(cloudinaryService.deleteImage).toHaveBeenCalledWith(
      'wallmix/wallpapers/test',
    );
  });

  it('informa o ID da imagem para remoção manual se a limpeza também falhar', async () => {
    repository.save.mockRejectedValueOnce(new Error('Database unavailable'));
    cloudinaryService.deleteImage.mockRejectedValueOnce(
      new Error('Cloudinary unavailable'),
    );

    const result = await service.create(readZip('valid.zip'));

    expect(result.failed[0]).toMatchObject({
      file: 'Wallpapers/carros/Carro-vermelho.png',
      imagePublicId: 'wallmix/wallpapers/test',
    });
    expect(result.failed[0].message).toContain('removida manualmente');
    expect(result.imported).toHaveLength(2);
  });
});
