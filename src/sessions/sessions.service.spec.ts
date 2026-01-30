import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SessionsService } from './sessions.service';
import { SessionsRepository } from './sessions.repository';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';

describe('SessionsService', () => {
  let service: SessionsService;
  let repository: jest.Mocked<SessionsRepository>;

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
    const mockRepository = {
      create: jest.fn().mockResolvedValue(mockSession),
      findById: jest.fn(),
      findAll: jest.fn().mockResolvedValue([mockSession]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: SessionsRepository, useValue: mockRepository },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
    repository = module.get(SessionsRepository) as jest.Mocked<SessionsRepository>;
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('deve criar uma sessão com sucesso', async () => {
      const dto: CreateSessionDto = {
        movieName: 'Filme Teste',
        roomNumber: 1,
        startTime: '2024-12-25T19:00:00Z',
        ticketPrice: 25,
      };

      const result = await service.create(dto);
      expect(result).toEqual(mockSession);
      expect(repository.create).toHaveBeenCalledWith(
        dto.movieName,
        dto.roomNumber,
        new Date(dto.startTime),
        dto.ticketPrice,
      );
    });
  });

  describe('findById', () => {
    it('deve retornar sessão quando encontrada', async () => {
      repository.findById.mockResolvedValue(mockSession);
      const result = await service.findById('session-uuid');
      expect(result).toEqual(mockSession);
      expect(repository.findById).toHaveBeenCalledWith('session-uuid');
    });

    it('deve lançar NotFoundException quando sessão não existe', async () => {
      repository.findById.mockResolvedValue(null);
      await expect(service.findById('inexistente')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.findById('inexistente')).rejects.toThrow(
        'Sessão com id inexistente não encontrada',
      );
    });
  });

  describe('findAll', () => {
    it('deve retornar lista de sessões', async () => {
      const result = await service.findAll();
      expect(result).toEqual([mockSession]);
      expect(repository.findAll).toHaveBeenCalled();
    });
  });
});
