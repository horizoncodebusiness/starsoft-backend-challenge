import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { SeatsService } from './seats.service';
import { SeatsRepository } from './seats.repository';
import { SessionsRepository } from '../sessions/sessions.repository';
import { ReservationsRepository } from '../reservations/reservations.repository';
import { SalesRepository } from '../sales/sales.repository';
import { CacheService } from '../cache/cache.service';
import { Seat } from './entities/seat.entity';
import { Session } from '../sessions/entities/session.entity';
import { CreateSeatsDto } from './dto/create-seats.dto';
import { SeatsAvailabilityResponseDto } from './dto/seat-availability.dto';

describe('SeatsService', () => {
  let service: SeatsService;
  let seatsRepository: jest.Mocked<SeatsRepository>;
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let cacheService: jest.Mocked<CacheService>;

  const mockSession: Session = {
    id: 'session-uuid',
    id_sequencial: 1,
    movie_name: 'Filme',
    room_number: 1,
    start_time: new Date(),
    ticket_price: 25,
    created_at: new Date(),
    updated_at: new Date(),
  } as Session;

  const mockSeat = {
    id: 'seat-uuid',
    id_sequencial: 1,
    session_id: 'session-uuid',
    session_id_sequencial: 1,
    seat_number: 'A1',
    row_number: 'A',
    column_number: 1,
    created_at: new Date(),
  } as unknown as Seat;

  const mockSeats = Array.from({ length: 16 }, (_, i) => ({
    ...mockSeat,
    id: `seat-${i}`,
    seat_number: `A${i + 1}`,
  })) as unknown as Seat[];

  beforeEach(async () => {
    const mockSeatsRepo = {
      createMany: jest.fn().mockResolvedValue(mockSeats),
      findBySessionId: jest.fn().mockResolvedValue(mockSeats),
      findBySeatNumbers: jest.fn().mockResolvedValue([mockSeat]),
    };

    const mockSessionsRepo = {
      findById: jest.fn(),
    };

    const mockReservationsRepo = {
      checkSeatsAvailability: jest.fn().mockResolvedValue([]),
      findReservationSeatsByReservationId: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
    };

    const mockSalesRepo = {
      findBySessionId: jest.fn().mockResolvedValue([]),
    };

    const mockCacheService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SeatsService,
        { provide: SeatsRepository, useValue: mockSeatsRepo },
        { provide: SessionsRepository, useValue: mockSessionsRepo },
        { provide: ReservationsRepository, useValue: mockReservationsRepo },
        { provide: SalesRepository, useValue: mockSalesRepo },
        { provide: CacheService, useValue: mockCacheService },
      ],
    }).compile();

    service = module.get<SeatsService>(SeatsService);
    seatsRepository = module.get(SeatsRepository) as jest.Mocked<SeatsRepository>;
    sessionsRepository = module.get(SessionsRepository) as jest.Mocked<SessionsRepository>;
    cacheService = module.get(CacheService) as jest.Mocked<CacheService>;
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const dto: CreateSeatsDto = {
      seats: mockSeats.map((s, i) => ({
        seatNumber: s.seat_number,
        rowNumber: 'A',
        columnNumber: i + 1,
      })),
    };

    it('deve lançar NotFoundException quando sessão não existe', async () => {
      sessionsRepository.findById.mockResolvedValue(null);
      await expect(service.create('session-uuid', dto)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.create('session-uuid', dto)).rejects.toThrow(
        'Sessão com id session-uuid não encontrada',
      );
    });

    it('deve lançar BadRequestException quando menos de 16 assentos', async () => {
      sessionsRepository.findById.mockResolvedValue(mockSession);
      const fewSeats: CreateSeatsDto = {
        seats: [{ seatNumber: 'A1', rowNumber: 'A', columnNumber: 1 }],
      };
      await expect(service.create('session-uuid', fewSeats)).rejects.toThrow(
        BadRequestException,
      );
      await expect(service.create('session-uuid', fewSeats)).rejects.toThrow(
        'Mínimo de 16 assentos por sessão',
      );
    });

    it('deve criar assentos com sucesso', async () => {
      sessionsRepository.findById.mockResolvedValue(mockSession);
      const result = await service.create('session-uuid', dto);
      expect(result).toEqual(mockSeats);
      expect(seatsRepository.createMany).toHaveBeenCalledWith(
        'session-uuid',
        mockSession.id_sequencial,
        dto.seats,
      );
    });
  });

  describe('findBySessionId', () => {
    it('deve retornar assentos da sessão', async () => {
      const result = await service.findBySessionId('session-uuid');
      expect(result).toEqual(mockSeats);
      expect(seatsRepository.findBySessionId).toHaveBeenCalledWith('session-uuid');
    });
  });

  describe('getAvailability', () => {
    it('deve retornar cache quando disponível', async () => {
      const cached: SeatsAvailabilityResponseDto = { seats: [] };
      cacheService.get.mockResolvedValue(cached);
      const result = await service.getAvailability('session-uuid');
      expect(result).toEqual(cached);
      expect(cacheService.get).toHaveBeenCalledWith('seats:availability:session-uuid');
    });

    it('deve calcular disponibilidade quando não há cache', async () => {
      cacheService.get.mockResolvedValue(null);
      const result = await service.getAvailability('session-uuid');
      expect(result).toHaveProperty('seats');
      expect(Array.isArray(result.seats)).toBe(true);
      expect(cacheService.set).toHaveBeenCalled();
    });
  });

  describe('findBySeatNumbers', () => {
    it('deve retornar assentos quando todos encontrados', async () => {
      seatsRepository.findBySeatNumbers.mockResolvedValue([mockSeat]);
      const result = await service.findBySeatNumbers('session-uuid', ['A1']);
      expect(result).toEqual([mockSeat]);
    });

    it('deve lançar NotFoundException quando alguns assentos não existem', async () => {
      seatsRepository.findBySeatNumbers.mockResolvedValue([]);
      await expect(
        service.findBySeatNumbers('session-uuid', ['A1', 'A2']),
      ).rejects.toThrow(NotFoundException);
      await expect(
        service.findBySeatNumbers('session-uuid', ['A1', 'A2']),
      ).rejects.toThrow('Alguns assentos não foram encontrados para esta sessão');
    });
  });
});
