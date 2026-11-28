import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Wallpaper } from '../entity/wallpaper.entity';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { CloudinaryModule } from 'src/cloudinary/cloudinary.module';

@Module({
  imports: [TypeOrmModule.forFeature([Wallpaper]), CloudinaryModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
