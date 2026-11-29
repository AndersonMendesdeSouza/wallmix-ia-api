import {
  BadGatewayException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'node:crypto';
import { Repository } from 'typeorm';
import { CreateWallpaperGenerationRequestDto } from '../dtos/request/create-wallpaper-generation-request.dto';
import { GenerateWallpaperRequestDto } from '../dtos/request/generate-wallpaper-request.dto';
import { WallpaperGeneration } from '../entity/wallpaper-generation.entity';
import { UsersService } from '../services/user.service';
import { AiService } from './ai.service';

@Injectable()
export class WallpaperGenerationService {
  private readonly logger = new Logger(WallpaperGenerationService.name);

  constructor(
    @InjectRepository(WallpaperGeneration)
    private readonly repository: Repository<WallpaperGeneration>,
    private readonly usersService: UsersService,
    private readonly aiService: AiService,
  ) {}

  async create(userId: string, request: CreateWallpaperGenerationRequestDto) {
    await this.usersService.ensureGenerationAccess(userId);
    const generation = await this.repository.save(
      this.repository.create({
        userId,
        type: request.tipo,
        backgroundId: request.backgroundId,
        status: 'pending',
        photoHash: null,
        result: null,
      }),
    );
    return this.toResponse(generation);
  }

  async findOne(userId: string, id: string) {
    const generation = await this.repository.findOne({ where: { id, userId } });
    if (!generation) {
      throw new NotFoundException('Geração não encontrada.');
    }
    if (generation.status === 'refund_pending') {
      await this.refundFailedGeneration(userId, id);
      generation.status = 'failed';
    }
    return this.toResponse(generation);
  }

  async generate(
    userId: string,
    request: GenerateWallpaperRequestDto,
    image: Express.Multer.File,
  ) {
    const photoHash = createHash('sha256').update(image.buffer).digest('hex');

    // O bloqueio dura apenas a reserva do crédito, nunca a chamada ao provedor de IA.
    const generation = await this.repository.manager.transaction(
      async (manager) => {
        const generations = manager.getRepository(WallpaperGeneration);
        const current = await generations.findOne({
          where: { id: request.generationId, userId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!current) {
          throw new NotFoundException('Geração não encontrada.');
        }
        if (
          current.type !== request.tipo ||
          current.backgroundId !== request.backgroundId ||
          (current.photoHash !== null && current.photoHash !== photoHash)
        ) {
          throw new ConflictException(
            'Esta geração já está vinculada a outra foto ou cenário.',
          );
        }
        if (current.status === 'completed') {
          return current;
        }
        if (current.status === 'failed') {
          throw new BadGatewayException(
            'A geração falhou e o crédito foi devolvido. Inicie uma nova tentativa.',
          );
        }
        if (current.status !== 'pending') {
          throw new ConflictException(
            'Esta geração ainda está em processamento. Consulte seu status.',
          );
        }

        await this.usersService.consumeCredit(userId, manager);
        current.status = 'generating';
        current.photoHash = photoHash;
        return generations.save(current);
      },
    );

    if (generation.status === 'completed' && generation.result) {
      return generation.result;
    }

    try {
      const result = await this.aiService.generateWallpaper({
        userImage: { buffer: image.buffer, mimetype: image.mimetype },
        type: generation.type,
        backgroundId: generation.backgroundId,
      });
      await this.repository.update(generation.id, {
        status: 'completed',
        result,
      });
      return result;
    } catch (error: unknown) {
      try {
        // A gravação pode ter sido confirmada no banco antes de a conexão cair.
        const saved = await this.repository.findOne({
          where: { id: generation.id, userId },
        });
        if (saved?.status === 'completed' && saved.result) {
          return saved.result;
        }
        await this.repository.update(
          { id: generation.id, userId, status: 'generating' },
          { status: 'refund_pending', result: null },
        );
        await this.refundFailedGeneration(userId, generation.id);
      } catch {
        this.logger.error(
          `Não foi possível confirmar a devolução da geração ${generation.id}.`,
        );
        throw new ServiceUnavailableException(
          'Não foi possível confirmar a devolução do crédito. Consulte o status desta geração antes de tentar novamente.',
        );
      }
      throw error;
    }
  }

  private async refundFailedGeneration(
    userId: string,
    id: string,
  ): Promise<void> {
    await this.repository.manager.transaction(async (manager) => {
      const generations = manager.getRepository(WallpaperGeneration);
      const generation = await generations.findOne({
        where: { id, userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!generation || generation.status !== 'refund_pending') {
        return;
      }
      await this.usersService.refundCredit(userId, manager);
      generation.status = 'failed';
      await generations.save(generation);
    });
  }

  private toResponse(generation: WallpaperGeneration) {
    return {
      id: generation.id,
      status: generation.status,
      result: generation.result,
    };
  }
}
