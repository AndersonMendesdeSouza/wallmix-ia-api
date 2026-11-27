import {
  IsBoolean,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';

export class WallpaperRequestDto {
  @IsString({ message: 'O título deve ser um texto.' })
  @Matches(/\S/, { message: 'O título não pode ficar em branco.' })
  @MaxLength(255, { message: 'O título deve ter no máximo 255 caracteres.' })
  title: string;

  @IsString({ message: 'A categoria deve ser um texto.' })
  @Matches(/\S/, { message: 'A categoria não pode ficar em branco.' })
  @MaxLength(255, { message: 'A categoria deve ter no máximo 255 caracteres.' })
  category: string;

  @IsString({ message: 'As palavras-chave devem ser um texto.' })
  @Matches(/\S/, { message: 'As palavras-chave não podem ficar em branco.' })
  keywords: string;

  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'A imagem deve ter uma URL HTTP ou HTTPS válida.' },
  )
  imageUrl: string;

  @IsUrl(
    { protocols: ['http', 'https'], require_protocol: true },
    { message: 'A miniatura deve ter uma URL HTTP ou HTTPS válida.' },
  )
  thumbnailUrl: string;

  @IsBoolean({ message: 'O destaque deve ser true ou false.' })
  isFeatured: boolean;
}
