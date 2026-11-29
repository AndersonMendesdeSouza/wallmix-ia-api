import { IsEnum, IsUUID } from 'class-validator';
import { GenerationType } from '../../ia/enum/GenerationType';

export class CreateWallpaperGenerationRequestDto {
  @IsEnum(GenerationType, {
    message: 'O tipo de geração deve ser moto, carro, familia ou desenho.',
  })
  tipo: GenerationType;

  @IsUUID('4', { message: 'O backgroundId deve ser um UUID versão 4 válido.' })
  backgroundId: string;
}
