import { Exclude } from 'class-transformer';
import type { Wallpaper } from '../../entity/wallpaper.entity';

export class WallpaperResponseDto {
  id: string;
  title: string;
  category: string;
  keywords: string;
  imageUrl: string;

  @Exclude()
  imagePublicId: string;

  thumbnailUrl: string;
  isFeatured: boolean;

  @Exclude()
  createdAt: Date;

  @Exclude()
  updatedAt: Date;

  constructor(wallpaper: Wallpaper) {
    this.id = wallpaper.id;
    this.title = wallpaper.title;
    this.category = wallpaper.category;
    this.keywords = wallpaper.keywords;
    this.imageUrl = wallpaper.imageUrl;
    this.imagePublicId = wallpaper.imagePublicId;
    this.thumbnailUrl = wallpaper.thumbnailUrl;
    this.isFeatured = wallpaper.isFeatured;
    this.createdAt = wallpaper.createdAt;
    this.updatedAt = wallpaper.updatedAt;
  }
}
