import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import type { Repository } from 'typeorm';
import { CloudinaryService } from '../src/cloudinary/cloudinary.service';
import { User } from '../src/entity/User.entity';
import { UsersService } from '../src/services/user.service';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));
jest.mock('../src/cloudinary/cloudinary.service', () => ({
  CloudinaryService: class CloudinaryService {},
}));
jest.mock('../src/entity/User.entity', () => ({ User: class User {} }));

describe('UsersService: atualização de perfil', () => {
  let service: UsersService;
  let user: User;
  const repository = {
    findOne: jest.fn(),
    update: jest.fn(),
  };
  const cloudinary = {
    uploadImage: jest.fn(),
    deleteImage: jest.fn(),
  };
  const image = { buffer: Buffer.from('imagem-validada-pelo-controller') };

  beforeEach(() => {
    jest.resetAllMocks();
    user = Object.assign(new User(), {
      id: 'c6700baa-eeb0-4ecb-8b50-15f388e9f6af',
      name: 'Nome Atual',
      email: 'atual@example.com',
      avatarUrl: 'https://example.com/foto-antiga.png',
      emailVerifiedAt: new Date('2026-01-01'),
      credits: 10,
      role: 'user',
    });
    repository.findOne.mockImplementation(
      (options: { where: { id?: string; email?: string } }) => {
        return Promise.resolve(options.where.id ? user : null);
      },
    );
    repository.update.mockImplementation(
      (_criteria: unknown, changes: Partial<User>) => {
        Object.assign(user, changes);
        return Promise.resolve({ affected: 1 });
      },
    );
    cloudinary.uploadImage.mockResolvedValue({
      imageUrl: 'https://example.com/avatar-novo.png',
      imagePublicId: 'wallmix/avatars/novo',
    });
    cloudinary.deleteImage.mockResolvedValue({ result: 'ok' });
    service = new UsersService(
      repository as unknown as Repository<User>,
      cloudinary as unknown as CloudinaryService,
    );
  });

  it('atualiza nome e e-mail sem alterar foto, role ou créditos', async () => {
    const result = await service.update(user.id, {
      name: ' Novo Nome ',
      email: ' NOVO@example.com ',
    });
    expect(result.name).toBe('Novo Nome');
    expect(result.email).toBe('novo@example.com');
    expect(result.emailVerifiedAt).toBeNull();
    expect(result.avatarUrl).toBe('https://example.com/foto-antiga.png');
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: user.id }),
      { name: 'Novo Nome', email: 'novo@example.com', emailVerifiedAt: null },
    );
    expect(user.credits).toBe(10);
    expect(user.role).toBe('user');
    expect(cloudinary.uploadImage).not.toHaveBeenCalled();
  });

  it('aceita atualizar apenas a foto e salva a URL do Cloudinary', async () => {
    const result = await service.update(user.id, {}, image);
    expect(cloudinary.uploadImage).toHaveBeenCalledWith(
      image,
      'wallmix/avatars',
    );
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: user.id }),
      { avatarUrl: 'https://example.com/avatar-novo.png' },
    );
    expect(result.avatarUrl).toBe('https://example.com/avatar-novo.png');
    expect(cloudinary.deleteImage).not.toHaveBeenCalled();
  });

  it('mantém a verificação quando o e-mail não mudou', async () => {
    await service.update(user.id, {
      name: 'Outro Nome',
      email: 'ATUAL@example.com',
    });
    expect(repository.update).toHaveBeenCalledWith(
      expect.objectContaining({ id: user.id }),
      { name: 'Outro Nome' },
    );
    expect(user.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it('bloqueia e-mail duplicado antes de enviar a foto', async () => {
    repository.findOne
      .mockResolvedValueOnce(user)
      .mockResolvedValueOnce({ id: 'outra-conta' });
    await expect(
      service.update(user.id, { email: 'duplicado@example.com' }, image),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(cloudinary.uploadImage).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('não salva nada quando o upload falha', async () => {
    cloudinary.uploadImage.mockRejectedValue(new Error('upload-falhou'));
    await expect(
      service.update(user.id, { name: 'Novo Nome' }, image),
    ).rejects.toThrow('upload-falhou');
    expect(repository.update).not.toHaveBeenCalled();
    expect(cloudinary.deleteImage).not.toHaveBeenCalled();
  });

  it('remove somente a imagem nova quando a escrita no banco falha', async () => {
    repository.update.mockRejectedValue(new Error('banco-falhou'));
    await expect(service.update(user.id, {}, image)).rejects.toThrow(
      'banco-falhou',
    );
    expect(cloudinary.deleteImage).toHaveBeenCalledWith('wallmix/avatars/novo');
    expect(user.avatarUrl).toBe('https://example.com/foto-antiga.png');
  });

  it('converte conflito simultâneo de e-mail em 409 e limpa o upload', async () => {
    const driverError = Object.assign(new Error('unique'), { code: '23505' });
    repository.update.mockRejectedValue(
      new QueryFailedError('UPDATE', [], driverError),
    );
    await expect(
      service.update(user.id, { email: 'novo@example.com' }, image),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(cloudinary.deleteImage).toHaveBeenCalledWith('wallmix/avatars/novo');
  });

  it('não apaga a imagem salva se somente a leitura da resposta falhar', async () => {
    repository.findOne
      .mockResolvedValueOnce(user)
      .mockRejectedValueOnce(new Error('leitura-falhou'));
    await expect(service.update(user.id, {}, image)).rejects.toThrow(
      'leitura-falhou',
    );
    expect(user.avatarUrl).toBe('https://example.com/avatar-novo.png');
    expect(cloudinary.deleteImage).not.toHaveBeenCalled();
  });

  it('rejeita atualização vazia', async () => {
    await expect(service.update(user.id, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('não envia foto de conta inexistente ou desativada', async () => {
    repository.findOne.mockResolvedValue(null);
    await expect(service.update(user.id, {}, image)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(cloudinary.uploadImage).not.toHaveBeenCalled();
  });
});
