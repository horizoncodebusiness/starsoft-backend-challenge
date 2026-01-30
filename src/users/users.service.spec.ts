import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { UsersService } from './users.service';
import { UsersRepository } from './users.repository';
import { User } from './entities/user.entity';

describe('UsersService', () => {
  let service: UsersService;
  let repository: jest.Mocked<UsersRepository>;

  const mockUser: User = {
    id: 'user-uuid',
    id_sequencial: 1,
    email: 'user@test.com',
    name: 'Usuario Teste',
    created_at: new Date(),
    updated_at: new Date(),
  } as User;

  beforeEach(async () => {
    const mockRepository = {
      create: jest.fn().mockResolvedValue(mockUser),
      findById: jest.fn(),
      findByEmail: jest.fn(),
      findAll: jest.fn().mockResolvedValue([mockUser]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: UsersRepository, useValue: mockRepository },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
    repository = module.get(UsersRepository) as jest.Mocked<UsersRepository>;
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('deve criar usuário quando email não existe', async () => {
      repository.findByEmail.mockResolvedValue(null);
      repository.create.mockResolvedValue(mockUser);
      const result = await service.create('user@test.com', 'Usuario Teste');
      expect(result).toEqual(mockUser);
      expect(repository.findByEmail).toHaveBeenCalledWith('user@test.com');
      expect(repository.create).toHaveBeenCalledWith('user@test.com', 'Usuario Teste');
    });

    it('deve lançar ConflictException quando email já existe', async () => {
      repository.findByEmail.mockResolvedValue(mockUser);
      await expect(service.create('user@test.com', 'Nome')).rejects.toThrow(
        ConflictException,
      );
      await expect(service.create('user@test.com', 'Nome')).rejects.toThrow(
        'Usuário com email user@test.com já existe',
      );
    });
  });

  describe('findById', () => {
    it('deve retornar usuário quando encontrado', async () => {
      repository.findById.mockResolvedValue(mockUser);
      const result = await service.findById('user-uuid');
      expect(result).toEqual(mockUser);
    });

    it('deve lançar NotFoundException quando não encontrado', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.findById('inexistente')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findByEmail', () => {
    it('deve retornar usuário por email', async () => {
      repository.findByEmail.mockResolvedValue(mockUser);
      const result = await service.findByEmail('user@test.com');
      expect(result).toEqual(mockUser);
    });

    it('deve lançar NotFoundException quando email não existe', async () => {
      repository.findByEmail.mockResolvedValue(null);
      await expect(service.findByEmail('nao@existe.com')).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('findAll', () => {
    it('deve retornar lista de usuários', async () => {
      const result = await service.findAll();
      expect(result).toEqual([mockUser]);
      expect(repository.findAll).toHaveBeenCalled();
    });
  });
});
