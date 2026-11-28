import {
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  MaxFileSizeValidator,
  Param,
  ParseFilePipe,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from 'src/auth/decorators/roles.decorator';
import { JwtAuthGuard } from 'src/auth/guards/jwt-auth.guard';
import { RolesGuard } from 'src/auth/guards/roles.guard';
import { UserRole } from 'src/dtos/enums/user-role.enum';
import { WallpaperRequestDto } from '../dtos/request/wallpaper-request.dto';
import {
  WALLPAPER_IMPORT_LIMITS,
  WallpapersService,
} from '../services/wallpapers.service';

@Controller('wallpapers')
@UseInterceptors(ClassSerializerInterceptor)
export class WallpapersController {
  constructor(private readonly wallpapersService: WallpapersService) { }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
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

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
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

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.wallpapersService.remove(id);
  }
}
