import { instanceToPlain } from 'class-transformer';
import { WallpaperResponseDto } from './wallpaper-response.dto';

describe('WallpaperResponseDto', () => {
  const wallpaper = {
    id: 'c6700baa-eeb0-4ecb-8b50-15f388e9f6af',
    title: 'Carro vermelho',
    category: 'carros',
    keywords: 'carro vermelho carros',
    imageUrl: 'https://example.com/wallpaper.png',
    imagePublicId: 'wallmix/wallpapers/internal-id',
    thumbnailUrl: 'https://example.com/thumbnail.png',
    isFeatured: false,
    createdAt: new Date('2026-11-27T12:00:00Z'),
    updatedAt: new Date('2026-11-27T12:00:00Z'),
  };

  it('serializa apenas os campos públicos usados pelo front', () => {
    const response = instanceToPlain(new WallpaperResponseDto(wallpaper));

    expect(response).toEqual({
      id: wallpaper.id,
      title: wallpaper.title,
      category: wallpaper.category,
      keywords: wallpaper.keywords,
      imageUrl: wallpaper.imageUrl,
      thumbnailUrl: wallpaper.thumbnailUrl,
      isFeatured: wallpaper.isFeatured,
    });
  });

  it('também exclui os campos internos dos registros na resposta da importação', () => {
    const response = instanceToPlain({
      total: 1,
      imported: [new WallpaperResponseDto(wallpaper)],
      failed: [],
    });

    expect(response).not.toHaveProperty('imported.0.imagePublicId');
    expect(response).not.toHaveProperty('imported.0.createdAt');
    expect(response).not.toHaveProperty('imported.0.updatedAt');
    expect(response).toHaveProperty('imported.0.id', wallpaper.id);
  });
});
