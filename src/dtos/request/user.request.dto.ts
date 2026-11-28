import {
  IsEmail,
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UserRequestDto {
  @IsString({
    message: 'O nome deve ser um texto',
  })
  @IsNotEmpty({
    message: 'O nome é obrigatório',
  })
  @MaxLength(120)
  name: string;

  @IsEmail(
    {},
    {
      message: 'Informe um e-mail válido',
    },
  )
  @MaxLength(255)
  email: string;

  @IsString({
    message: 'A senha deve ser um texto',
  })
  @MinLength(8, {
    message:
      'A senha deve possuir pelo menos 8 caracteres',
  })
  @MaxLength(72)
  password: string;
}