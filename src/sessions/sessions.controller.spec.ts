import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';

describe('SessionsController', () => {
  let controller: SessionsController;
  let service: jest.Mocked<SessionsService>;

  const mockSession: Session = {
    id: 'session-uuid',
    id_sequencial: 1,
    movie_name: 'Filme Teste',
    room_number: 1,
    start_time: new Date('2024-12-25T19:00:00Z'),
    ticket_price: 25,
    created_at: new Date(),
    updated_at: new Date(),
  } as Session;

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findById: jest.fn(),
      findAll: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SessionsController],
      providers: [{ provide: SessionsService, useValue: mockService }],
    }).compile();

    controller = module.get<SessionsController>(SessionsController);
    service = module.get(SessionsService) as jest.Mocked<SessionsService>;
  });

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('deve criar sessão e retornar 201', async () => {
      const dto: CreateSessionDto = {
        movieName: 'Filme Teste',
        roomNumber: 1,
        startTime: '2024-12-25T19:00:00Z',
        ticketPrice: 25,
      };
      service.create.mockResolvedValue(mockSession);
      const result = await controller.create(dto);
      expect(result).toEqual(mockSession);
      expect(service.create).toHaveBeenCalledWith(dto);
    });
  });

  describe('findOne', () => {
    it('deve retornar sessão por id', async () => {
      service.findById.mockResolvedValue(mockSession);
      const result = await controller.findOne('session-uuid');
      expect(result).toEqual(mockSession);
      expect(service.findById).toHaveBeenCalledWith('session-uuid');
    });

    it('deve lançar NotFoundException quando não encontrada', async () => {
      service.findById.mockRejectedValue(
        new NotFoundException('Session with id x not found'),
      );
      await expect(controller.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('deve retornar lista de sessões', async () => {
      service.findAll.mockResolvedValue([mockSession]);
      const result = await controller.findAll();
      expect(result).toEqual([mockSession]);
      expect(service.findAll).toHaveBeenCalled();
    });
  });
});
