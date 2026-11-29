import { UnauthorizedException, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import type { Repository } from 'typeorm';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { UserRole } from '../src/dtos/enums/user-role.enum';
import { CreditPackageEntity } from '../src/entity/credit.package.entity';
import { CreditPackagesController } from '../src/controllers/credit-packages.controller';
import { CreditPackagesService } from '../src/services/credit-packages.service';

// A autorização, a validação, o controller e o service são reais; o banco é isolado.
jest.mock('../src/auth/guards/jwt-auth.guard', () => ({
  JwtAuthGuard: class JwtAuthGuard {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

describe('Pacotes de créditos', () => {
  let app: INestApplication<Server>;
  let creditPackages: CreditPackageEntity[] = [];
  const validPackage = {
    name: 'Pacote fim de ano',
    credits: 20,
    priceInCents: 1990,
  };
  const repository = {
    create: jest.fn((values: Partial<CreditPackageEntity>) =>
      Object.assign(
        new CreditPackageEntity(),
        {
          isActive: true,
          googleProductId: null,
        },
        values,
      ),
    ),
    save: jest.fn((creditPackage: CreditPackageEntity) => {
      const saved = Object.assign(creditPackage, {
        id: 'ba633c4a-8034-4b40-a1e4-165625fce547',
        createdAt: new Date('2026-11-29T12:00:00Z'),
        updatedAt: new Date('2026-11-29T12:00:00Z'),
      });
      creditPackages.push(saved);
      return Promise.resolve(saved);
    }),
    find: jest.fn(() => Promise.resolve(creditPackages)),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CreditPackagesController],
      providers: [
        {
          provide: CreditPackagesService,
          useValue: new CreditPackagesService(
            repository as unknown as Repository<CreditPackageEntity>,
          ),
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const incoming = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user?: { role: UserRole };
          }>();
          if (incoming.headers.authorization === 'Bearer admin') {
            incoming.user = { role: UserRole.ADMIN };
          } else if (incoming.headers.authorization === 'Bearer user') {
            incoming.user = { role: UserRole.USER };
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

  beforeEach(() => {
    jest.clearAllMocks();
    creditPackages = [];
  });
  afterAll(() => app.close());

  it('exige autenticação para consultar pacotes', async () => {
    await request(app.getHttpServer()).get('/credit-packages').expect(401);
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('exige autenticação para criar pacotes', async () => {
    await request(app.getHttpServer())
      .post('/credit-packages')
      .send(validPackage)
      .expect(401);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('nega a listagem a um usuário comum', async () => {
    await request(app.getHttpServer())
      .get('/credit-packages')
      .set('Authorization', 'Bearer user')
      .expect(403);
    expect(repository.find).not.toHaveBeenCalled();
  });

  it('nega a criação a um usuário comum', async () => {
    await request(app.getHttpServer())
      .post('/credit-packages')
      .set('Authorization', 'Bearer user')
      .send(validPackage)
      .expect(403);
    expect(repository.save).not.toHaveBeenCalled();
  });

  it('cria e lista o pacote com preço em centavos e sem exigir produto da Google Play', async () => {
    await request(app.getHttpServer())
      .post('/credit-packages')
      .set('Authorization', 'Bearer admin')
      .send({ ...validPackage, name: '  Pacote fim de ano  ' })
      .expect(201)
      .expect((response: { body: CreditPackageEntity }) => {
        expect(response.body).toMatchObject({
          ...validPackage,
          googleProductId: null,
          isActive: true,
        });
      });

    expect(repository.create).toHaveBeenCalledWith(validPackage);
    expect(repository.save).toHaveBeenCalledTimes(1);

    await request(app.getHttpServer())
      .get('/credit-packages')
      .set('Authorization', 'Bearer admin')
      .expect(200)
      .expect((response: { body: CreditPackageEntity[] }) => {
        expect(response.body).toHaveLength(1);
        expect(response.body[0].priceInCents).toBe(1990);
      });
    expect(repository.find).toHaveBeenCalledWith({
      order: { createdAt: 'DESC' },
    });
  });

  it.each([
    { name: '   ' },
    { name: 'a'.repeat(101) },
    { credits: 0 },
    { credits: -1 },
    { credits: 1.5 },
    { credits: '20' },
    { credits: 2147483648 },
    { priceInCents: 0 },
    { priceInCents: -1 },
    { priceInCents: 19.9 },
    { priceInCents: '1990' },
    { priceInCents: 2147483648 },
    { isActive: false },
  ])(
    'recusa valores inválidos ou campos não permitidos: %o',
    async (changes) => {
      await request(app.getHttpServer())
        .post('/credit-packages')
        .set('Authorization', 'Bearer admin')
        .send({ ...validPackage, ...changes })
        .expect(400);
      expect(repository.save).not.toHaveBeenCalled();
    },
  );

  it('aceita os menores valores válidos', async () => {
    await request(app.getHttpServer())
      .post('/credit-packages')
      .set('Authorization', 'Bearer admin')
      .send({ name: 'Pacote mínimo', credits: 1, priceInCents: 1 })
      .expect(201);
  });

  it('retorna uma lista vazia quando ainda não há planos', async () => {
    await request(app.getHttpServer())
      .get('/credit-packages')
      .set('Authorization', 'Bearer admin')
      .expect(200)
      .expect([]);
  });
});
