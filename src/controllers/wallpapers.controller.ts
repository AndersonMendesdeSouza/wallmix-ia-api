import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  ParseFilePipe,
  MaxFileSizeValidator,
  Patch,
  Post,
  UploadedFile,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { WallpaperRequestDto } from '../dtos/request/wallpaper-request.dto';
import {
  WALLPAPER_IMPORT_LIMITS,
  WallpapersService,
} from '../services/wallpapers.service';

@Controller('wallpapers')
@UseInterceptors(ClassSerializerInterceptor)
export class WallpapersController {
  constructor(private readonly wallpapersService: WallpapersService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: WALLPAPER_IMPORT_LIMITS.zipBytes, files: 1 },
    }),
  )
  create(
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({
            maxSize: WALLPAPER_IMPORT_LIMITS.zipBytes,
          }),
        ],
      }),
    )
    file: Express.Multer.File,
  ) {
    return this.wallpapersService.create(file);
  }

  @Get()
  findAll() {
    return this.wallpapersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.wallpapersService.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(
      new ValidationPipe({
        expectedType: WallpaperRequestDto,
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        skipUndefinedProperties: true,
      }),
    )
    wallpaperRequestDto: Partial<WallpaperRequestDto>,
  ) {
    return this.wallpapersService.update(id, wallpaperRequestDto);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.wallpapersService.remove(id);
  }
}
