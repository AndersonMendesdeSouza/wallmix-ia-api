import { UnauthorizedException, ValidationPipe } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { AiController } from '../src/ia/ai.controller';
import { AiService } from '../src/ia/ai.service';
import { WallpaperGenerationService } from '../src/ia/wallpaper-generation.service';

jest.mock('../src/auth/guards/jwt-auth.guard', () => ({
  JwtAuthGuard: class JwtAuthGuard {},
}));
jest.mock('../src/ia/ai.service', () => ({ AiService: class AiService {} }));
jest.mock('../src/ia/wallpaper-generation.service', () => ({
  WallpaperGenerationService: class WallpaperGenerationService {},
}));

// Mantém a validação real de arquivos usando o mesmo carregador dos testes de perfil.
jest.mock('load-esm', () => ({
  loadEsm(moduleName: string): Promise<unknown> {
    const { Script, constants } =
      jest.requireActual<typeof import('node:vm')>('node:vm');
    const result: unknown = new Script(
      `import(${JSON.stringify(moduleName)})`,
      { importModuleDynamically: constants.USE_MAIN_CONTEXT_DEFAULT_LOADER },
    ).runInThisContext();
    return result as Promise<unknown>;
  },
}));

describe('Rotas de geração autenticada', () => {
  let app: INestApplication<Server>;
  const userId = '2e5de845-2195-4dba-8435-ceadad70a2c7';
  const generationId = '6f08c38a-41a1-4019-9f1e-91f4c688a389';
  const backgroundId = 'f25ae178-c449-4418-a9df-ac68d0f1fdbf';
  const generations = {
    create: jest.fn(),
    findOne: jest.fn(),
    generate: jest.fn(),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AiController],
      providers: [
        { provide: AiService, useValue: {} },
        { provide: WallpaperGenerationService, useValue: generations },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const incoming = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user?: { id: string };
          }>();
          if (incoming.headers.authorization !== 'Bearer test') {
            throw new UnauthorizedException();
          }
          incoming.user = { id: userId };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication({ logger: false });
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
  });

  beforeEach(() => jest.clearAllMocks());
  afterAll(() => app.close());

  it('exige login para criar, consultar e enviar uma geração', async () => {
    await request(app.getHttpServer()).post('/ai/generations').expect(401);
    await request(app.getHttpServer())
      .get(`/ai/generations/${generationId}`)
      .expect(401);
    await request(app.getHttpServer())
      .post('/ai/generate-wallpaper')
      .expect(401);
    expect(generations.create).not.toHaveBeenCalled();
    expect(generations.findOne).not.toHaveBeenCalled();
    expect(generations.generate).not.toHaveBeenCalled();
  });

  it('usa a identidade autenticada ao criar o registro', async () => {
    generations.create.mockResolvedValue({
      id: generationId,
      status: 'pending',
      result: null,
    });
    await request(app.getHttpServer())
      .post('/ai/generations')
      .set('Authorization', 'Bearer test')
      .send({ tipo: 'moto', backgroundId })
      .expect(201);
    expect(generations.create).toHaveBeenCalledWith(userId, {
      tipo: 'moto',
      backgroundId,
    });
  });

  it('rejeita dados de outra conta enviados no corpo', async () => {
    await request(app.getHttpServer())
      .post('/ai/generations')
      .set('Authorization', 'Bearer test')
      .send({ tipo: 'moto', backgroundId, userId: 'outro' })
      .expect(400);
    expect(generations.create).not.toHaveBeenCalled();
  });

  it('consulta o registro apenas para a identidade autenticada', async () => {
    generations.findOne.mockResolvedValue({
      id: generationId,
      status: 'generating',
      result: null,
    });
    await request(app.getHttpServer())
      .get(`/ai/generations/${generationId}`)
      .set('Authorization', 'Bearer test')
      .expect(200);
    expect(generations.findOne).toHaveBeenCalledWith(userId, generationId);
  });

  it('rejeita status com ID inválido antes de consultar', async () => {
    await request(app.getHttpServer())
      .get('/ai/generations/invalido')
      .set('Authorization', 'Bearer test')
      .expect(400);
    expect(generations.findOne).not.toHaveBeenCalled();
  });

  it('não inicia a geração sem foto', async () => {
    await request(app.getHttpServer())
      .post('/ai/generate-wallpaper')
      .set('Authorization', 'Bearer test')
      .field('generationId', generationId)
      .field('tipo', 'moto')
      .field('backgroundId', backgroundId)
      .expect(422);
    expect(generations.generate).not.toHaveBeenCalled();
  });

  it('envia a foto validada e o registro para a conta autenticada', async () => {
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    generations.generate.mockResolvedValue({ success: true });
    await request(app.getHttpServer())
      .post('/ai/generate-wallpaper')
      .set('Authorization', 'Bearer test')
      .field('generationId', generationId)
      .field('tipo', 'moto')
      .field('backgroundId', backgroundId)
      .attach('imagem', png, { filename: 'foto.png', contentType: 'image/png' })
      .expect(({ body }: { body: unknown }) => {
        expect(body).toEqual({ success: true });
      })
      .expect(201);
    expect(generations.generate).toHaveBeenCalledWith(
      userId,
      { generationId, tipo: 'moto', backgroundId },
      expect.objectContaining({ buffer: png, mimetype: 'image/png' }),
    );
  });

  it('recusa um arquivo que não é uma imagem antes da geração', async () => {
    await request(app.getHttpServer())
      .post('/ai/generate-wallpaper')
      .set('Authorization', 'Bearer test')
      .field('generationId', generationId)
      .field('tipo', 'moto')
      .field('backgroundId', backgroundId)
      .attach('imagem', Buffer.from('texto'), {
        filename: 'foto.png',
        contentType: 'image/png',
      })
      .expect(422);
    expect(generations.generate).not.toHaveBeenCalled();
  });
});
