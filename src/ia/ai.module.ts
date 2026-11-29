import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallpaper } from '../entity/wallpaper.entity';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { CloudinaryModule } from 'src/cloudinary/cloudinary.module';
import { WallpaperGeneration } from '../entity/wallpaper-generation.entity';
import { UsersModule } from '../modules/user.module';
import { WallpaperGenerationService } from './wallpaper-generation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Wallpaper, WallpaperGeneration]),
    CloudinaryModule,
    UsersModule,
  ],
  controllers: [AiController],
  providers: [AiService, WallpaperGenerationService],
})
export class AiModule {}
