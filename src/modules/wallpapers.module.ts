import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WallpapersService } from '../services/wallpapers.service';
import { WallpapersController } from '../controllers/wallpapers.controller';
import { Wallpaper } from '../entity/wallpaper.entity';
import { CloudinaryModule } from '../cloudinary/cloudinary.module';

@Module({
  imports: [TypeOrmModule.forFeature([Wallpaper]), CloudinaryModule],
  controllers: [WallpapersController],
  providers: [WallpapersService],
})
export class WallpapersModule {}
