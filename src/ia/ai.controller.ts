import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseFilePipeBuilder,
  ParseUUIDPipe,
  Post,
  UploadedFile,
  UseInterceptors,
  UseGuards,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { GenerateWallpaperRequestDto } from '../dtos/request/generate-wallpaper-request.dto';
import { AiService } from './ai.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserResponseDto } from '../dtos/response/user.response.dto';
import { CreateWallpaperGenerationRequestDto } from '../dtos/request/create-wallpaper-generation-request.dto';
import { WallpaperGenerationService } from './wallpaper-generation.service';

@Controller('ai')
export class AiController {
  constructor(
    private readonly aiService: AiService,
    private readonly generations: WallpaperGenerationService,
  ) {}

  @Post('perguntar')
  async perguntar(@Body('mensagem') mensagem: string) {
    return this.aiService.perguntar(mensagem);
  }

  @Get('modelos')
  async listarModelos() {
    return this.aiService.listarModelos();
  }

  @Post('generations')
  @UseGuards(JwtAuthGuard)
  createGeneration(
    @CurrentUser() user: UserResponseDto,
    @Body() body: CreateWallpaperGenerationRequestDto,
  ) {
    return this.generations.create(user.id, body);
  }

  @Get('generations/:id')
  @UseGuards(JwtAuthGuard)
  generationStatus(
    @CurrentUser() user: UserResponseDto,
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
  ) {
    return this.generations.findOne(user.id, id);
  }

  @Post('generate-wallpaper')
  @UseGuards(JwtAuthGuard)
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
    @CurrentUser() user: UserResponseDto,
  ) {
    return this.generations.generate(user.id, body, imagem);
  }
}
