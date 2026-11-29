import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { EntityManager, Repository } from 'typeorm';
import { GenerationType } from './enum/GenerationType';
import type { AiService } from './ai.service';
import type { UsersService } from '../services/user.service';
import { WallpaperGeneration } from '../entity/wallpaper-generation.entity';
import { WallpaperGenerationService } from './wallpaper-generation.service';

jest.mock('./ai.service', () => ({ AiService: class AiService {} }));
jest.mock('../services/user.service', () => ({
  UsersService: class UsersService {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

describe('Créditos da geração de wallpaper', () => {
  const userId = '7cd9c7d5-1db0-463a-8947-f2828ac7d310';
  const id = 'f4558f99-2823-47fa-8721-67325d8f8a87';
  const request = {
    generationId: id,
    tipo: GenerationType.MOTO,
    backgroundId: 'f25ae178-c449-4418-a9df-ac68d0f1fdbf',
  };
  const image = {
    buffer: Buffer.from('foto de teste'),
    mimetype: 'image/jpeg',
  } as Express.Multer.File;
  const result = {
    success: true,
    type: GenerationType.MOTO,
    backgroundId: request.backgroundId,
    image: {
      url: 'https://example.com/result.png',
      publicId: 'wallmix/generated/test',
      mimeType: 'image/png',
      size: 200,
      width: 720,
      height: 1280,
      format: 'png',
    },
  };
  let generation: WallpaperGeneration;
  let service: WallpaperGenerationService;
  let balance: number;
  const users = {
    ensureGenerationAccess: jest.fn(),
    consumeCredit: jest.fn(),
    refundCredit: jest.fn(),
  };
  const ai = { generateWallpaper: jest.fn() };
  const repository = {
    create: jest.fn(),
    save: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    manager: { transaction: jest.fn() },
  };
  const manager = {
    getRepository: () => repository,
  } as unknown as EntityManager;

  beforeEach(() => {
    jest.resetAllMocks();
    balance = 1;
    generation = Object.assign(new WallpaperGeneration(), {
      id,
      userId,
      backgroundId: request.backgroundId,
      type: request.tipo,
      status: 'pending',
      photoHash: null,
      result: null,
    });
    repository.create.mockImplementation(
      (values: Partial<WallpaperGeneration>) => ({ ...generation, ...values }),
    );
    repository.findOne.mockImplementation(
      ({ where }: { where: { id: string; userId: string } }) =>
        Promise.resolve(
          where.id === generation.id && where.userId === generation.userId
            ? { ...generation }
            : null,
        ),
    );
    repository.save.mockImplementation((value: WallpaperGeneration) => {
      generation = { ...value };
      return Promise.resolve({ ...generation });
    });
    repository.update.mockImplementation(
      (_criteria: unknown, changes: Partial<WallpaperGeneration>) => {
        Object.assign(generation, changes);
        return Promise.resolve({ affected: 1 });
      },
    );
    repository.manager.transaction.mockImplementation(
      async (callback: (manager: EntityManager) => Promise<unknown>) => {
        const previous = { ...generation };
        const previousBalance = balance;
        try {
          return await callback(manager);
        } catch (error: unknown) {
          generation = previous;
          balance = previousBalance;
          throw error;
        }
      },
    );
    users.consumeCredit.mockImplementation(() => {
      if (balance < 1) {
        throw new ForbiddenException();
      }
      balance -= 1;
    });
    users.refundCredit.mockImplementation(() => {
      balance += 1;
    });
    ai.generateWallpaper.mockResolvedValue(result);
    service = new WallpaperGenerationService(
      repository as unknown as Repository<WallpaperGeneration>,
      users as unknown as UsersService,
      ai as unknown as AiService,
    );
  });

  it('cria o registro sem consumir crédito nem chamar a IA', async () => {
    await expect(service.create(userId, request)).resolves.toMatchObject({
      id,
      status: 'pending',
      result: null,
    });
    expect(users.ensureGenerationAccess).toHaveBeenCalledWith(userId);
    expect(users.consumeCredit).not.toHaveBeenCalled();
    expect(ai.generateWallpaper).not.toHaveBeenCalled();
    expect(balance).toBe(1);
  });

  it('usa o último crédito antes da IA e guarda o resultado', async () => {
    ai.generateWallpaper.mockImplementation(() => {
      expect(balance).toBe(0);
      return Promise.resolve(result);
    });
    await expect(service.generate(userId, request, image)).resolves.toEqual(
      result,
    );
    expect(generation.status).toBe('completed');
    expect(generation.result).toEqual(result);
    expect(users.refundCredit).not.toHaveBeenCalled();
  });

  it('reenvio da mesma geração devolve o resultado sem cobrar novamente', async () => {
    await service.generate(userId, request, image);
    await expect(service.generate(userId, request, image)).resolves.toEqual(
      result,
    );
    expect(users.consumeCredit).toHaveBeenCalledTimes(1);
    expect(ai.generateWallpaper).toHaveBeenCalledTimes(1);
    expect(balance).toBe(0);
  });

  it('não permite reaproveitar o registro com outra foto', async () => {
    await service.generate(userId, request, image);
    await expect(
      service.generate(userId, request, {
        ...image,
        buffer: Buffer.from('outra foto'),
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(users.consumeCredit).toHaveBeenCalledTimes(1);
  });

  it('devolve o crédito quando a IA falha e não devolve novamente ao consultar', async () => {
    ai.generateWallpaper.mockRejectedValue(new BadGatewayException());
    await expect(
      service.generate(userId, request, image),
    ).rejects.toBeInstanceOf(BadGatewayException);
    await service.findOne(userId, id);
    await expect(
      service.generate(userId, request, image),
    ).rejects.toBeInstanceOf(BadGatewayException);
    expect(balance).toBe(1);
    expect(generation.status).toBe('failed');
    expect(users.refundCredit).toHaveBeenCalledTimes(1);
  });

  it('não chama IA nem refund se o débito for negado', async () => {
    balance = 0;
    await expect(
      service.generate(userId, request, image),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(ai.generateWallpaper).not.toHaveBeenCalled();
    expect(users.refundCredit).not.toHaveBeenCalled();
    expect(generation.status).toBe('pending');
  });

  it('mantém a devolução pendente quando o banco falha e tenta novamente na consulta', async () => {
    ai.generateWallpaper.mockRejectedValue(new BadGatewayException());
    users.refundCredit.mockRejectedValueOnce(new Error('Falha simulada'));
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    await expect(service.generate(userId, request, image)).rejects.toThrow(
      'Não foi possível confirmar a devolução',
    );
    expect(generation.status).toBe('refund_pending');
    expect(balance).toBe(0);
    await expect(service.findOne(userId, id)).resolves.toMatchObject({
      status: 'failed',
    });
    expect(balance).toBe(1);
    await service.findOne(userId, id);
    expect(users.refundCredit).toHaveBeenCalledTimes(2);
    log.mockRestore();
  });

  it('não devolve crédito se o resultado foi salvo antes de a conexão cair', async () => {
    repository.update.mockImplementationOnce(
      (_criteria: unknown, changes: Partial<WallpaperGeneration>) => {
        Object.assign(generation, changes);
        return Promise.reject(new Error('Conexão perdida após commit'));
      },
    );
    await expect(service.generate(userId, request, image)).resolves.toEqual(
      result,
    );
    expect(users.refundCredit).not.toHaveBeenCalled();
    expect(balance).toBe(0);
  });

  it('impede consultar ou executar a geração de outra conta', async () => {
    await expect(service.findOne('outro-usuario', id)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.generate('outro-usuario', request, image),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(users.consumeCredit).not.toHaveBeenCalled();
  });

  it('não executa outra chamada enquanto a geração está em andamento', async () => {
    let finish: (value: typeof result) => void = () => undefined;
    ai.generateWallpaper.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const first = service.generate(userId, request, image);
    // Aguarda a reserva terminar e a primeira chamada entrar no provedor simulado.
    await new Promise<void>((resolve) => {
      setImmediate(resolve);
    });
    await expect(
      service.generate(userId, request, image),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(users.consumeCredit).toHaveBeenCalledTimes(1);
    finish(result);
    await first;
  });
});
