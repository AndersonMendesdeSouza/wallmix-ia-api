import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { CloudinaryService } from '../cloudinary/cloudinary.service';
import { SubscriptionPlan } from '../dtos/enums/subscription-plain.enum';
import { SubscriptionStatus } from '../dtos/enums/SubscriptionStatus.enum';
import { User } from '../entity/User.entity';
import { UsersService } from './user.service';

jest.mock('../cloudinary/cloudinary.service', () => ({
  CloudinaryService: class CloudinaryService {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

describe('Acesso à geração por plano e saldo', () => {
  const repository = { findOne: jest.fn(), update: jest.fn() };
  const service = new UsersService(
    repository as unknown as Repository<User>,
    {} as CloudinaryService,
  );
  let user: User;

  beforeEach(() => {
    jest.clearAllMocks();
    user = Object.assign(new User(), {
      id: 'user',
      isActive: true,
      credits: 1,
      subscriptionPlan: SubscriptionPlan.PRO,
      subscriptionStatus: SubscriptionStatus.ACTIVE,
      subscriptionExpiresAt: null,
    });
    repository.findOne.mockImplementation(() => Promise.resolve(user));
    repository.update.mockImplementation(
      (_where: unknown, changes: Partial<User>) => {
        Object.assign(user, changes);
        return Promise.resolve({ affected: 1 });
      },
    );
  });

  it('permite usar exatamente o último crédito', async () => {
    await expect(
      service.ensureGenerationAccess(user.id),
    ).resolves.toBeUndefined();
  });

  it.each([
    { credits: 0 },
    { subscriptionPlan: SubscriptionPlan.FREE },
    { subscriptionStatus: SubscriptionStatus.INACTIVE },
    { subscriptionStatus: SubscriptionStatus.EXPIRED },
    { subscriptionStatus: SubscriptionStatus.ON_HOLD },
    { subscriptionExpiresAt: new Date(Date.now() - 60_000) },
    { subscriptionStatus: SubscriptionStatus.CANCELED },
  ])('nega acesso com %o', async (changes) => {
    Object.assign(user, changes);
    await expect(
      service.ensureGenerationAccess(user.id),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('preserva o período pago de uma assinatura cancelada ainda válida', async () => {
    user.subscriptionStatus = SubscriptionStatus.CANCELED;
    user.subscriptionExpiresAt = new Date(Date.now() + 60_000);
    await expect(
      service.ensureGenerationAccess(user.id),
    ).resolves.toBeUndefined();
  });

  describe('Ativação temporária do Pro', () => {
    it('ativa uma conta gratuita com 5 créditos e libera a geração', async () => {
      user.subscriptionPlan = SubscriptionPlan.FREE;
      user.subscriptionStatus = SubscriptionStatus.INACTIVE;
      user.credits = 0;
      const activated = await service.activatePro(user.id);
      expect(activated).toMatchObject({
        credits: 5,
        subscriptionPlan: SubscriptionPlan.PRO,
        subscriptionStatus: SubscriptionStatus.ACTIVE,
        subscriptionExpiresAt: null,
      });
      expect(activated.creditsUpdatedAt).toBeInstanceOf(Date);
      await expect(
        service.ensureGenerationAccess(user.id),
      ).resolves.toBeUndefined();
    });

    it('permite a ativação temporária de uma assinatura anteriormente expirada', async () => {
      user.subscriptionStatus = SubscriptionStatus.EXPIRED;
      user.subscriptionExpiresAt = new Date(Date.now() - 60_000);
      await service.activatePro(user.id);
      await expect(
        service.ensureGenerationAccess(user.id),
      ).resolves.toBeUndefined();
    });

    it('mantém os 5 créditos do método atual em vez de acumular em reenvios', async () => {
      await service.activatePro(user.id);
      await service.activatePro(user.id);
      expect(user.credits).toBe(5);
    });

    it('aguarda a gravação antes de consultar e confirmar a ativação', async () => {
      let finish: (value: { affected: number }) => void = () => undefined;
      repository.update.mockReturnValueOnce(
        new Promise((resolve) => {
          finish = resolve;
        }),
      );
      const activation = service.activatePro(user.id);
      expect(repository.findOne).not.toHaveBeenCalled();
      finish({ affected: 1 });
      await activation;
      expect(repository.findOne).toHaveBeenCalledTimes(1);
    });

    it('não confirma ativação se a gravação falhar', async () => {
      repository.update.mockRejectedValueOnce(new Error('Falha simulada'));
      await expect(service.activatePro(user.id)).rejects.toThrow(
        'Falha simulada',
      );
      expect(repository.findOne).not.toHaveBeenCalled();
    });

    it('recusa contas desativadas ou inexistentes', async () => {
      repository.update.mockResolvedValueOnce({ affected: 0 });
      await expect(service.activatePro(user.id)).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(repository.findOne).not.toHaveBeenCalled();
    });
  });
});
