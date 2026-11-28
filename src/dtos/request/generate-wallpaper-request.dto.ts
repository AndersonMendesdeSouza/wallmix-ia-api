import { IsEnum, IsUUID } from 'class-validator';
import { GenerationType } from '../../ia/enum/GenerationType';

export class GenerateWallpaperRequestDto {
  @IsEnum(GenerationType, {
    message: 'O tipo de geração deve ser moto, carro ou familia.',
  })
  tipo: GenerationType;

  @IsUUID('4', { message: 'O backgroundId deve ser um UUID versão 4 válido.' })
  backgroundId: string;
}
