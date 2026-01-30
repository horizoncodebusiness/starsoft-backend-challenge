import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { UsersController } from './users.controller';
import { UsersService } from './users.service';
import { User } from './entities/user.entity';

describe('UsersController', () => {
  let controller: UsersController;
  let service: jest.Mocked<UsersService>;

  const mockUser: User = {
    id: 'user-uuid',
    id_sequencial: 1,
    email: 'user@test.com',
    name: 'Usuario Teste',
    created_at: new Date(),
    updated_at: new Date(),
  } as User;

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findById: jest.fn(),
      findByEmail: jest.fn(),
      findAll: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [UsersController],
      providers: [{ provide: UsersService, useValue: mockService }],
    }).compile();

    controller = module.get<UsersController>(UsersController);
    service = module.get(UsersService) as jest.Mocked<UsersService>;
  });

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('deve criar usuário', async () => {
      service.create.mockResolvedValue(mockUser);
      const result = await controller.create({
        email: 'user@test.com',
        name: 'Usuario Teste',
      });
      expect(result).toEqual(mockUser);
      expect(service.create).toHaveBeenCalledWith('user@test.com', 'Usuario Teste');
    });
  });

  describe('findOne', () => {
    it('deve retornar usuário por id', async () => {
      service.findById.mockResolvedValue(mockUser);
      const result = await controller.findOne('user-uuid');
      expect(result).toEqual(mockUser);
    });

    it('deve lançar NotFoundException quando não encontrado', async () => {
      service.findById.mockRejectedValue(new NotFoundException('User not found'));
      await expect(controller.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByEmail', () => {
    it('deve retornar usuário por email', async () => {
      service.findByEmail.mockResolvedValue(mockUser);
      const result = await controller.findByEmail('user@test.com');
      expect(result).toEqual(mockUser);
    });
  });

  describe('findAll', () => {
    it('deve retornar lista de usuários', async () => {
      service.findAll.mockResolvedValue([mockUser]);
      const result = await controller.findAll();
      expect(result).toEqual([mockUser]);
    });
  });
});
