import { UnauthorizedException, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { UserRole } from '../src/dtos/enums/user-role.enum';
import { UsersService } from '../src/services/user.service';
import { UsersController } from '../src/controllers/user.controller';

// O guard de teste fornece a identidade; a autorização da rota e o RolesGuard são reais.
jest.mock('../src/auth/guards/jwt-auth.guard', () => ({
  JwtAuthGuard: class JwtAuthGuard {},
}));
jest.mock('../src/services/user.service', () => ({
  UsersService: class UsersService {},
}));

// Usa o carregador ESM do Node para manter a validação real de arquivos no Jest.
jest.mock('load-esm', () => ({
  loadEsm(moduleName: string): Promise<unknown> {
    const { Script, constants } =
      jest.requireActual<typeof import('node:vm')>('node:vm');
    const result: unknown = new Script(
      `import(${JSON.stringify(moduleName)})`,
      {
        importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER,
      },
    ).runInThisContext();
    return result as Promise<unknown>;
  },
}));

describe('UsersController: acesso à conta', () => {
  let app: INestApplication<Server>;
  const ownerId = 'c6700baa-eeb0-4ecb-8b50-15f388e9f6af';
  const otherId = 'b5043819-236d-4ca0-84b1-553c11db712c';
  const usersService = {
    findOne: jest.fn((id: string) =>
      Promise.resolve({ id, name: 'Pessoa Teste' }),
    ),
    findAll: jest.fn(() => Promise.resolve([])),
    deactivate: jest.fn(() => Promise.resolve({ success: true })),
    update: jest.fn((id: string, values: { name?: string; email?: string }) =>
      Promise.resolve({ id, ...values }),
    ),
    activatePro: jest.fn((id: string) =>
      Promise.resolve({
        id,
        subscriptionPlan: 'pro',
        subscriptionStatus: 'active',
        credits: 5,
      }),
    ),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: usersService }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const incoming = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user?: { id: string; role: UserRole };
          }>();

          if (incoming.headers.authorization === 'Bearer owner') {
            incoming.user = { id: ownerId, role: UserRole.USER };
          } else if (incoming.headers.authorization === 'Bearer admin') {
            incoming.user = { id: ownerId, role: UserRole.ADMIN };
          } else {
            throw new UnauthorizedException();
          }

          return true;
        },
      })
      .compile();

    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());
  afterAll(() => app.close());

  it('exige login para ativar o Pro', async () => {
    await request(app.getHttpServer()).post('/users/activatePro').expect(401);
    expect(usersService.activatePro).not.toHaveBeenCalled();
  });

  it('ativa o Pro da conta autenticada, ignorando um ID de outra pessoa no corpo', async () => {
    await request(app.getHttpServer())
      .post('/users/activatePro')
      .set('Authorization', 'Bearer owner')
      .send({ userId: otherId })
      .expect(201)
      .expect({
        id: ownerId,
        subscriptionPlan: 'pro',
        subscriptionStatus: 'active',
        credits: 5,
      });
    expect(usersService.activatePro).toHaveBeenCalledWith(ownerId);
  });

  it('permite ao usuário consultar o próprio ID', async () => {
    await request(app.getHttpServer())
      .get(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .expect(200)
      .expect({ id: ownerId, name: 'Pessoa Teste' });

    expect(usersService.findOne).toHaveBeenCalledWith(ownerId);
  });

  it('nega a consulta de outra conta antes de buscar seus dados', async () => {
    await request(app.getHttpServer())
      .get(`/users/${otherId}`)
      .set('Authorization', 'Bearer owner')
      .expect(403);

    expect(usersService.findOne).not.toHaveBeenCalled();
  });

  it('mantém a consulta administrativa a outra conta', async () => {
    await request(app.getHttpServer())
      .get(`/users/${otherId}`)
      .set('Authorization', 'Bearer admin')
      .expect(200);

    expect(usersService.findOne).toHaveBeenCalledWith(otherId);
  });

  it('exige autenticação', async () => {
    await request(app.getHttpServer()).get(`/users/${ownerId}`).expect(401);

    expect(usersService.findOne).not.toHaveBeenCalled();
  });

  it('rejeita um ID inválido', async () => {
    await request(app.getHttpServer())
      .get('/users/id-invalido')
      .set('Authorization', 'Bearer owner')
      .expect(400);

    expect(usersService.findOne).not.toHaveBeenCalled();
  });

  it('mantém a listagem de contas restrita aos administradores', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', 'Bearer owner')
      .expect(403);

    expect(usersService.findAll).not.toHaveBeenCalled();
  });

  it('mantém a exclusão restrita aos administradores', async () => {
    await request(app.getHttpServer())
      .delete(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .expect(403);

    expect(usersService.deactivate).not.toHaveBeenCalled();
  });

  it('atualiza o próprio perfil e normaliza nome e e-mail', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .send({ name: ' Novo Nome ', email: ' NOVO@example.com ' })
      .expect(200)
      .expect({ id: ownerId, name: 'Novo Nome', email: 'novo@example.com' });
  });

  it('impede atualizar dados de outra conta', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${otherId}`)
      .set('Authorization', 'Bearer owner')
      .send({ name: 'Outro Nome' })
      .expect(403);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('permite update administrativo de outra conta', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${otherId}`)
      .set('Authorization', 'Bearer admin')
      .send({ name: 'Novo Nome' })
      .expect(200);
  });

  it('não aceita update sem autenticação', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${ownerId}`)
      .send({ name: 'Novo Nome' })
      .expect(401);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('rejeita alterações de role, créditos, senha ou URL de avatar pelo body', async () => {
    for (const values of [
      { role: 'admin' },
      { credits: 100 },
      { password: 'senha123' },
      { avatarUrl: 'https://example.com/foto.png' },
    ]) {
      await request(app.getHttpServer())
        .patch(`/users/${ownerId}`)
        .set('Authorization', 'Bearer owner')
        .send(values)
        .expect(400);
    }
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('rejeita nome vazio, e-mail inválido e campos nulos', async () => {
    for (const values of [
      { name: ' ' },
      { email: 'invalido' },
      { name: null },
      { email: null },
    ]) {
      await request(app.getHttpServer())
        .patch(`/users/${ownerId}`)
        .set('Authorization', 'Bearer owner')
        .send(values)
        .expect(400);
    }
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('recebe uma imagem real e dados no mesmo update multipart', async () => {
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aZxkAAAAASUVORK5CYII=',
      'base64',
    );
    await request(app.getHttpServer())
      .patch(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .field('name', 'Com Foto')
      .attach('imagem', image, {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect((response) => {
        if (response.status !== 200) {
          throw new Error(JSON.stringify(response.body));
        }
      })
      .expect(200);
    expect(usersService.update).toHaveBeenCalledWith(
      ownerId,
      expect.objectContaining({ name: 'Com Foto' }),
      expect.objectContaining({ buffer: image }),
    );
  });

  it('rejeita arquivo de texto disfarçado de imagem', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .attach('imagem', Buffer.from('arquivo de texto'), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(400);
    expect(usersService.update).not.toHaveBeenCalled();
  });

  it('rejeita imagem maior que 5 MB antes de chamar o serviço', async () => {
    await request(app.getHttpServer())
      .patch(`/users/${ownerId}`)
      .set('Authorization', 'Bearer owner')
      .attach('imagem', Buffer.alloc(5 * 1024 * 1024 + 1), {
        filename: 'avatar.png',
        contentType: 'image/png',
      })
      .expect(413);
    expect(usersService.update).not.toHaveBeenCalled();
  });
});
