import {
  Body,
  Controller,
  Get,
  HttpStatus,
  ParseFilePipeBuilder,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { GenerateWallpaperRequestDto } from '../dtos/request/generate-wallpaper-request.dto';
import { AiService } from './ai.service';

@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('perguntar')
  async perguntar(@Body('mensagem') mensagem: string) {
    return this.aiService.perguntar(mensagem);
  }

  @Get('modelos')
  async listarModelos() {
    return this.aiService.listarModelos();
  }

  @Post('generate-wallpaper')
  @UseInterceptors(
    FileInterceptor('imagem', {
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
    }),
  )
  async generateWallpaper(
    @UploadedFile(
      new ParseFilePipeBuilder()
        .addFileTypeValidator({
          fileType: /^image\/(jpeg|png|webp)$/,
        })
        .addMaxSizeValidator({
          maxSize: 10 * 1024 * 1024,
        })
        .build({
          fileIsRequired: true,
          errorHttpStatusCode: HttpStatus.UNPROCESSABLE_ENTITY,
        }),
    )
    imagem: Express.Multer.File,

    @Body() body: GenerateWallpaperRequestDto,
  ) {
    return this.aiService.generateWallpaper({
      userImage: {
        buffer: imagem.buffer,
        mimetype: imagem.mimetype,
      },
      type: body.tipo,
      backgroundId: body.backgroundId,
    });
  }
}
