import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { GoogleGenAI } from '@google/genai';
import { Repository } from 'typeorm';
import { GenerationType } from './enum/GenerationType';
import { GENERATION_PROMPTS } from './prompt/generation-prompts';
import { Wallpaper } from 'src/entity/wallpaper.entity';
import { CloudinaryService } from 'src/cloudinary/cloudinary.service';

// Ajuste este caminho de acordo com seu projeto

type ImageFile = {
  buffer: Buffer;
  mimetype: string;
};

type GenerateWallpaperParams = {
  userImage: ImageFile;
  type: GenerationType;
  backgroundId: string;
};

@Injectable()
export class AiService {
  private readonly ai: GoogleGenAI;

  constructor(
    private readonly config: ConfigService,
    private readonly cloudinaryService: CloudinaryService,

    @InjectRepository(Wallpaper)
    private readonly wallpaperRepository: Repository<Wallpaper>,
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');

    if (!apiKey) {
      throw new Error('GEMINI_API_KEY não configurada');
    }

    this.ai = new GoogleGenAI({ apiKey });
  }

  async perguntar(mensagem: string) {
    if (typeof mensagem !== 'string' || !mensagem.trim()) {
      throw new BadRequestException('Mensagem obrigatória');
    }

    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      try {
        const response = await this.ai.models.generateContent({
          model: 'gemini-3.5-flash-lite',
          contents: mensagem.trim(),
        });

        return {
          pergunta: mensagem.trim(),
          resposta: response.text,
        };
      } catch (error: unknown) {
        const status = this.getErrorStatus(error);

        console.error(
          `Erro na tentativa ${tentativa}:`,
          error,
        );

        if (status !== 503 || tentativa === 3) {
          throw new InternalServerErrorException(
            'Não foi possível consultar a IA',
          );
        }

        await new Promise<void>((resolve) => {
          setTimeout(resolve, tentativa * 2000);
        });
      }
    }

    throw new InternalServerErrorException(
      'Não foi possível consultar a IA',
    );
  }

  async listarModelos() {
    const modelos: {
      nome: string | undefined;
      metodos: string[] | undefined;
    }[] = [];

    try {
      const response = await this.ai.models.list();

      for await (const model of response) {
        modelos.push({
          nome: model.name,
          metodos: model.supportedActions,
        });
      }

      return modelos;
    } catch (error: unknown) {
      console.error('Erro ao listar modelos:', error);

      throw new BadGatewayException(
        'Não foi possível listar os modelos do Gemini',
      );
    }
  }

  async generateWallpaper({
    userImage,
    type,
    backgroundId,
  }: GenerateWallpaperParams) {
    if (!userImage?.buffer) {
      throw new BadRequestException(
        'A foto principal é obrigatória',
      );
    }

    const specificPrompt = GENERATION_PROMPTS[type];

    if (!specificPrompt) {
      throw new BadRequestException(
        'Tipo de geração inválido',
      );
    }

    const background =
      await this.wallpaperRepository.findOne({
        where: {
          id: backgroundId,
        },
      });

    if (!background) {
      throw new NotFoundException(
        'O plano de fundo selecionado não foi encontrado',
      );
    }

    if (!background.imageUrl) {
      throw new BadRequestException(
        'O plano de fundo não possui uma imagem válida',
      );
    }

    /*
     * O plano de fundo é buscado no banco e baixado
     * da URL salva no Cloudinary.
     */
    const backgroundImage = await this.downloadImage(
      background.imageUrl,
    );

    const prompt = `
Você é um especialista em composição fotográfica realista para wallpapers de celular.

ORDEM DAS IMAGENS:
- A primeira imagem contém o elemento principal enviado pelo usuário.
- A segunda imagem é o plano de fundo escolhido pelo usuário.

OBJETIVO:
Crie uma nova imagem integrando o elemento principal da primeira imagem
ao cenário apresentado na segunda imagem.

INSTRUÇÕES ESPECÍFICAS:
${specificPrompt}

REGRAS GERAIS:
- Gere apenas uma imagem final.
- Crie uma composição fotográfica realista e profissional.
- Preserve rigorosamente o elemento principal da primeira imagem.
- Utilize o cenário da segunda imagem como referência visual principal.
- Harmonize iluminação, sombras, reflexos, cores e perspectiva.
- Não inclua textos, legendas, molduras, logos ou marcas d'água.
- Não invente elementos desnecessários.
- Não produza colagem, comparação, antes e depois ou tela dividida.
- Não coloque as duas imagens lado a lado.
- A imagem final deve ocupar toda a tela.
- Produza a imagem no formato vertical 9:16 para celular.
- Mantenha o elemento principal bem enquadrado.
- Evite colocar elementos importantes nas áreas do relógio,
  notificações e ícones do celular.
`;

    try {
      const response =
        await this.ai.models.generateContent({
          model: 'gemini-3.1-flash-lite-image',

          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: prompt,
                },
                {
                  inlineData: {
                    mimeType: userImage.mimetype,
                    data: userImage.buffer.toString(
                      'base64',
                    ),
                  },
                },
                {
                  inlineData: {
                    mimeType: backgroundImage.mimetype,
                    data: backgroundImage.buffer.toString(
                      'base64',
                    ),
                  },
                },
              ],
            },
          ],

          config: {
            responseModalities: ['IMAGE'],
            imageConfig: {
              aspectRatio: '9:16',
            },
          },
        });

      const parts =
        response.candidates?.[0]?.content?.parts ?? [];

      const generatedPart = parts.find(
        (part) =>
          !part.thought &&
          Boolean(part.inlineData?.data?.trim()),
      );

      const imageBase64 =
        generatedPart?.inlineData?.data?.trim();

      const mimeType =
        generatedPart?.inlineData?.mimeType ??
        'image/png';

      if (!imageBase64) {
        throw new BadGatewayException(
          'O Gemini não retornou uma imagem válida',
        );
      }

      /*
       * Converte o Base64 retornado pelo Gemini
       * em um Buffer para enviar ao Cloudinary.
       */
      const generatedBuffer = Buffer.from(
        imageBase64,
        'base64',
      );

      if (generatedBuffer.length === 0) {
        throw new BadGatewayException(
          'A imagem retornada pelo Gemini está vazia',
        );
      }

      /*
       * Envia a imagem gerada para:
       * wallmix/generated
       */
      const uploadedImage =
        await this.cloudinaryService.uploadGeneratedWallpaper(
          generatedBuffer,
        );

      /*
       * Retorna apenas os dados do Cloudinary.
       * Não retorna mais o Base64.
       */
      return {
        success: true,
        type,
        backgroundId,

        image: {
          url: uploadedImage.imageUrl,
          publicId: uploadedImage.imagePublicId,
          mimeType,
          size: uploadedImage.size,
          width: uploadedImage.width,
          height: uploadedImage.height,
          format: uploadedImage.format,
        },
      };
    } catch (error: unknown) {
      console.error(
        'Erro ao gerar wallpaper:',
        error,
      );

      if (
        error instanceof BadRequestException ||
        error instanceof NotFoundException ||
        error instanceof BadGatewayException ||
        error instanceof InternalServerErrorException
      ) {
        throw error;
      }

      throw new BadGatewayException(
        'Não foi possível gerar o wallpaper. Tente novamente.',
      );
    }
  }

  private async downloadImage(
    imageUrl: string,
  ): Promise<ImageFile> {
    try {
      const response = await fetch(imageUrl);

      if (!response.ok) {
        throw new Error(
          `Falha ao baixar imagem: ${response.status}`,
        );
      }

      const contentType =
        response.headers
          .get('content-type')
          ?.split(';')[0]
          .trim() ?? 'image/jpeg';

      if (!contentType.startsWith('image/')) {
        throw new Error(
          'O plano de fundo selecionado não é uma imagem',
        );
      }

      const arrayBuffer = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      if (buffer.length === 0) {
        throw new Error(
          'A imagem do plano de fundo está vazia',
        );
      }

      if (buffer.length > 15 * 1024 * 1024) {
        throw new Error(
          'A imagem do plano de fundo excede 15 MB',
        );
      }

      return {
        buffer,
        mimetype: contentType,
      };
    } catch (error: unknown) {
      console.error(
        'Erro ao baixar plano de fundo:',
        error,
      );

      throw new BadGatewayException(
        'Não foi possível carregar o plano de fundo selecionado',
      );
    }
  }

  private getErrorStatus(error: unknown): number | undefined {
    if (
      typeof error === 'object' &&
      error !== null &&
      'status' in error &&
      typeof error.status === 'number'
    ) {
      return error.status;
    }

    return undefined;
  }
}