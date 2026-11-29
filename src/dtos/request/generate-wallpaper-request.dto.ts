import { IsUUID } from 'class-validator';
import { CreateWallpaperGenerationRequestDto } from './create-wallpaper-generation-request.dto';

export class GenerateWallpaperRequestDto extends CreateWallpaperGenerationRequestDto {
  @IsUUID('4', { message: 'O generationId deve ser um UUID versão 4 válido.' })
  generationId: string;
}
