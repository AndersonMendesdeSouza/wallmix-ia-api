import { UnauthorizedException } from '@nestjs/common';
import type { ExecutionContext, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import type { Repository } from 'typeorm';
import request from 'supertest';
import { JwtAuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { CloudinaryService } from '../src/cloudinary/cloudinary.service';
import { WallpapersController } from '../src/controllers/wallpapers.controller';
import { UserRole } from '../src/dtos/enums/user-role.enum';
import type { Wallpaper } from '../src/entity/wallpaper.entity';
import { WallpapersService } from '../src/services/wallpapers.service';

jest.mock('../src/auth/guards/jwt-auth.guard', () => ({
  JwtAuthGuard: class JwtAuthGuard {},
}));
jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));
jest.mock('../src/cloudinary/cloudinary.service', () => ({
  CloudinaryService: class CloudinaryService {},
}));
jest.mock('../src/entity/wallpaper.entity', () => ({
  Wallpaper: class Wallpaper {},
}));

describe('Exclusão administrativa de wallpapers', () => {
  let app: INestApplication<Server>;
  let service: WallpapersService;
  const id = 'c6700baa-eeb0-4ecb-8b50-15f388e9f6af';
  const repository = {
    delete: jest.fn<Promise<{ affected: number }>, [string]>(),
  };

  beforeAll(async () => {
    service = new WallpapersService(
      repository as unknown as Repository<Wallpaper>,
      {} as CloudinaryService,
    );
    const module = await Test.createTestingModule({
      controllers: [WallpapersController],
      providers: [{ provide: WallpapersService, useValue: service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const incoming = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user?: { id: string; role: UserRole };
          }>();
          const token = incoming.headers.authorization;
          if (token !== 'Bearer admin' && token !== 'Bearer user') {
            throw new UnauthorizedException();
          }
          incoming.user = {
            id,
            role: token === 'Bearer admin' ? UserRole.ADMIN : UserRole.USER,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication({ logger: false });
    await app.init();
  });

  beforeEach(() =>
    repository.delete.mockReset().mockResolvedValue({ affected: 1 }),
  );
  afterAll(() => app.close());

  it('permite excluir com role admin e passa o ID ao repositório', async () => {
    await request(app.getHttpServer())
      .delete(`/wallpapers/${id}`)
      .set('Authorization', 'Bearer admin')
      .expect(200)
      .expect('Deletado');
    expect(repository.delete).toHaveBeenCalledWith(id);
  });

  it('bloqueia usuários comuns antes de acessar o banco', async () => {
    await request(app.getHttpServer())
      .delete(`/wallpapers/${id}`)
      .set('Authorization', 'Bearer user')
      .expect(403);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('exige autenticação', async () => {
    await request(app.getHttpServer()).delete(`/wallpapers/${id}`).expect(401);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('valida o ID', async () => {
    await request(app.getHttpServer())
      .delete('/wallpapers/invalido')
      .set('Authorization', 'Bearer admin')
      .expect(400);
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('retorna 404 se o wallpaper não existir', async () => {
    repository.delete.mockResolvedValue({ affected: 0 });
    await request(app.getHttpServer())
      .delete(`/wallpapers/${id}`)
      .set('Authorization', 'Bearer admin')
      .expect(404);
  });

  it('aguarda a conclusão do banco antes de informar sucesso', async () => {
    let finish: (result: { affected: number }) => void = () => undefined;
    repository.delete.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    let resolved = false;
    const deletion = service.remove(id).then((result) => {
      resolved = true;
      return result;
    });
    await Promise.resolve();
    expect(resolved).toBe(false);
    finish({ affected: 1 });
    await expect(deletion).resolves.toBe('Deletado');
  });

  it('não informa sucesso quando o banco falha', async () => {
    repository.delete.mockRejectedValue(new Error('Falha simulada'));
    await request(app.getHttpServer())
      .delete(`/wallpapers/${id}`)
      .set('Authorization', 'Bearer admin')
      .expect(500);
  });
});
