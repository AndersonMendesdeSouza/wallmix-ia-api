import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v2 as cloudinary } from 'cloudinary';
import type { UploadApiResponse } from 'cloudinary';
import { Readable } from 'node:stream';

@Injectable()
export class CloudinaryService {
  constructor(configService: ConfigService) {
    cloudinary.config({
      cloud_name: configService.getOrThrow<string>('CLOUDINARY_CLOUD_NAME'),
      api_key: configService.getOrThrow<string>('CLOUDINARY_API_KEY'),
      api_secret: configService.getOrThrow<string>('CLOUDINARY_API_SECRET'),
      secure: true,
    });
  }

  async uploadImage(file: { buffer: Buffer }) {
    try {
      const result = await new Promise<UploadApiResponse>((resolve, reject) => {
        const upload = cloudinary.uploader.upload_stream(
          {
            folder: 'wallmix/wallpapers',
            resource_type: 'image',
          },
          (error, result) => {
            if (error || !result) {
              reject(new Error(error?.message ?? 'Upload falhou'));
              return;
            }

            resolve(result);
          },
        );

        Readable.from(file.buffer).pipe(upload);
      });

      return {
        imageUrl: result.secure_url,
        imagePublicId: result.public_id,
      };
    } catch (error) {
      throw new InternalServerErrorException(
        'Erro ao enviar imagem ao Cloudinary',
        { cause: error },
      );
    }
  }

  getThumbnailUrl(publicId: string): string {
    return cloudinary.url(publicId, {
      secure: true,
      width: 480,
      crop: 'limit',
      quality: 'auto',
      fetch_format: 'auto',
    });
  }

  async deleteImage(publicId: string) {
    try {
      const result: unknown = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'image',
        invalidate: true,
      });

      if (
        typeof result !== 'object' ||
        result === null ||
        !('result' in result) ||
        (result.result !== 'ok' && result.result !== 'not found')
      ) {
        throw new Error('Exclusão não confirmada');
      }

      return result;
    } catch (error) {
      throw new InternalServerErrorException(
        'Erro ao excluir imagem do Cloudinary',
        { cause: error },
      );
    }
  }
}
