import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'bcrypt';
import { IsNull, QueryFailedError, Repository } from 'typeorm';
import { CloudinaryService } from 'src/cloudinary/cloudinary.service';
import { UpdateUserRequestDto } from 'src/dtos/request/update-user.request.dto';
import { UserRequestDto } from 'src/dtos/request/user.request.dto';
import { UserResponseDto } from 'src/dtos/response/user.response.dto';
import { User } from 'src/entity/User.entity';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly passwordSaltRounds = 12;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly cloudinaryService: CloudinaryService,
  ) {}

  async create(dto: UserRequestDto): Promise<UserResponseDto> {
    const email = this.normalizeEmail(dto.email);

    const existingUser = await this.userRepository.findOne({
      where: {
        email,
      },
      withDeleted: true,
    });

    if (existingUser) {
      throw new ConflictException(
        'Já existe uma conta cadastrada com este e-mail',
      );
    }

    const passwordHash = await hash(dto.password, this.passwordSaltRounds);

    const user = this.userRepository.create({
      name: dto.name.trim(),
      email,
      passwordHash,
      credits: 0,
    });

    const savedUser = await this.userRepository.save(user);

    return new UserResponseDto(savedUser);
  }

  async update(
    id: string,
    dto: UpdateUserRequestDto,
    imagem?: { buffer: Buffer },
  ): Promise<UserResponseDto> {
    const user = await this.findEntity(id);
    const changes: Partial<User> = {};

    if (dto.name !== undefined) {
      changes.name = dto.name.trim();
    }

    if (dto.email !== undefined) {
      const email = this.normalizeEmail(dto.email);
      if (email !== user.email) {
        const existingUser = await this.userRepository.findOne({
          where: { email },
          withDeleted: true,
        });

        if (existingUser && existingUser.id !== id) {
          throw new ConflictException('Este e-mail já está cadastrado');
        }

        changes.email = email;
        changes.emailVerifiedAt = null;
      }
    }

    if (!imagem && Object.keys(changes).length === 0) {
      if (dto.email !== undefined) {
        return new UserResponseDto(user);
      }
      throw new BadRequestException(
        'Informe nome, e-mail ou uma foto para atualizar',
      );
    }

    let uploaded: { imageUrl: string; imagePublicId: string } | undefined;
    if (imagem) {
      uploaded = await this.cloudinaryService.uploadImage(
        imagem,
        'wallmix/avatars',
      );
      changes.avatarUrl = uploaded.imageUrl;
    }

    try {
      // Atualiza apenas o perfil para preservar alterações simultâneas de créditos e plano.
      const result = await this.userRepository.update(
        { id, isActive: true, deletedAt: IsNull() },
        changes,
      );
      if (result.affected !== 1) {
        throw new NotFoundException('Usuário não encontrado');
      }
    } catch (error: unknown) {
      if (uploaded) {
        try {
          await this.cloudinaryService.deleteImage(uploaded.imagePublicId);
        } catch {
          this.logger.error(
            'Não foi possível remover a foto enviada após a falha ao salvar o perfil.',
          );
        }
      }

      if (error instanceof QueryFailedError) {
        const driverError: unknown = error.driverError;
        if (
          typeof driverError === 'object' &&
          driverError !== null &&
          'code' in driverError &&
          driverError.code === '23505'
        ) {
          throw new ConflictException('Este e-mail já está cadastrado');
        }
      }

      throw error;
    }

    return this.findOne(id);
  }

  async findAll(): Promise<UserResponseDto[]> {
    const user = await this.userRepository.find();

    return user;
  }

  async findOne(id: string): Promise<UserResponseDto> {
    const user = await this.findEntity(id);

    return new UserResponseDto(user);
  }

  async findByEmail(email: string): Promise<UserResponseDto | null> {
    const normalizedEmail = this.normalizeEmail(email);

    const user = await this.userRepository.findOne({
      where: {
        email: normalizedEmail,
        isActive: true,
      },
    });

    if (!user) {
      return null;
    }

    return new UserResponseDto(user);
  }

  /**
   * Retorna a entidade com o passwordHash.
   * Use somente dentro do AuthService.
   */
  async findByEmailWithPassword(email: string): Promise<User | null> {
    const normalizedEmail = this.normalizeEmail(email);

    return this.userRepository
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', {
        email: normalizedEmail,
      })
      .andWhere('user.isActive = true')
      .andWhere('user.deletedAt IS NULL')
      .getOne();
  }

  /**
   * Remove um crédito de forma atômica.
   *
   * Execute antes de chamar o Gemini.
   * Se a geração falhar, execute refundCredit().
   */
  async consumeCredit(userId: string): Promise<UserResponseDto> {
    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        credits: () => '"credits" - 1',
        creditsUpdatedAt: new Date(),
      })
      .where('id = :userId', {
        userId,
      })
      .andWhere('"isActive" = true')
      .andWhere('"deletedAt" IS NULL')
      .andWhere('"credits" > 0')
      .execute();

    if (result.affected !== 1) {
      const user = await this.userRepository.findOne({
        where: {
          id: userId,
        },
        withDeleted: true,
      });

      if (!user) {
        throw new NotFoundException('Usuário não encontrado');
      }

      if (!user.isActive || user.deletedAt) {
        throw new ForbiddenException('Esta conta está desativada');
      }

      throw new ForbiddenException('Você não possui créditos disponíveis');
    }

    return this.findOne(userId);
  }

  /**
   * Devolve um crédito se a geração falhar.
   */
  async refundCredit(userId: string): Promise<UserResponseDto> {
    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        credits: () => '"credits" + 1',
        creditsUpdatedAt: new Date(),
      })
      .where('id = :userId', {
        userId,
      })
      .andWhere('"isActive" = true')
      .andWhere('"deletedAt" IS NULL')
      .execute();

    if (result.affected !== 1) {
      throw new NotFoundException(
        'Usuário não encontrado para devolver o crédito',
      );
    }

    return this.findOne(userId);
  }

  /**
   * Adiciona créditos ao usuário.
   *
   * Use somente depois de validar um pagamento,
   * renovação de assinatura ou bônus no backend.
   *
   * Não exponha diretamente em uma rota pública.
   */
  async addCredits(userId: string, amount: number): Promise<UserResponseDto> {
    if (!Number.isInteger(amount) || amount <= 0) {
      throw new BadRequestException(
        'A quantidade de créditos deve ser um número inteiro positivo',
      );
    }

    const result = await this.userRepository
      .createQueryBuilder()
      .update(User)
      .set({
        credits: () => '"credits" + :amount',
        creditsUpdatedAt: new Date(),
      })
      .where('id = :userId', {
        userId,
      })
      .andWhere('"isActive" = true')
      .andWhere('"deletedAt" IS NULL')
      .setParameter('amount', amount)
      .execute();

    if (result.affected !== 1) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return this.findOne(userId);
  }

  async updateLastLogin(userId: string): Promise<void> {
    const result = await this.userRepository.update(
      {
        id: userId,
        isActive: true,
      },
      {
        lastLoginAt: new Date(),
      },
    );

    if (result.affected !== 1) {
      throw new NotFoundException('Usuário não encontrado');
    }
  }

  async deactivate(id: string) {
    const user = await this.findEntity(id);

    user.isActive = false;

    await this.userRepository.save(user);
    await this.userRepository.softDelete(id);

    return {
      success: true,
      message: 'Conta desativada com sucesso',
    };
  }

  /**
   * Retorna a entidade internamente.
   * Não utilize essa resposta diretamente no controller.
   */
  private async findEntity(id: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: {
        id,
        isActive: true,
      },
    });

    if (!user) {
      throw new NotFoundException('Usuário não encontrado');
    }

    return user;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }
}
