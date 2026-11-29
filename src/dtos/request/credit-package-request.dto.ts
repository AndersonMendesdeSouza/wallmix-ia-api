import { IsInt, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class CreditPackageRequestDto {
  @IsString({ message: 'O nome do pacote deve ser um texto.' })
  @Matches(/\S/, { message: 'Informe o nome do pacote.' })
  @MaxLength(100, { message: 'O nome deve ter no máximo 100 caracteres.' })
  name: string;

  @IsInt({ message: 'A quantidade de créditos deve ser um número inteiro.' })
  @Min(1, { message: 'O pacote deve conter pelo menos 1 crédito.' })
  @Max(2147483647, {
    message: 'A quantidade de créditos ultrapassa o limite permitido.',
  })
  credits: number;

  @IsInt({ message: 'O preço deve ser informado em centavos inteiros.' })
  @Min(1, { message: 'O preço deve ser de pelo menos 1 centavo.' })
  @Max(2147483647, { message: 'O preço ultrapassa o limite permitido.' })
  priceInCents: number;
}
