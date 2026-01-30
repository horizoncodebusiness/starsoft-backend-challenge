import { Test, TestingModule } from '@nestjs/testing';
import {
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ReservationsService } from './reservations.service';
import { ReservationsRepository } from './reservations.repository';
import { SessionsRepository } from '../sessions/sessions.repository';
import { UsersRepository } from '../users/users.repository';
import { SeatsRepository } from '../seats/seats.repository';
import { DistributedLockService } from '../cache/distributed-lock.service';
import { CacheService } from '../cache/cache.service';
import { KafkaProducerService } from '../messaging/kafka/kafka.producer.service';
import { Reservation, ReservationStatus } from './entities/reservation.entity';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Session } from '../sessions/entities/session.entity';
import { User } from '../users/entities/user.entity';
import { Seat } from '../seats/entities/seat.entity';

describe('ReservationsService', () => {
  let service: ReservationsService;
  let reservationsRepository: jest.Mocked<ReservationsRepository>;
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let usersRepository: jest.Mocked<UsersRepository>;
  let seatsRepository: jest.Mocked<SeatsRepository>;
  let lockService: jest.Mocked<DistributedLockService>;
  let cacheService: jest.Mocked<CacheService>;
  let kafkaProducer: jest.Mocked<KafkaProducerService>;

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

  const mockUser: User = {
    id: 'user-uuid',
    id_sequencial: 1,
    email: 'user@test.com',
    name: 'User',
    created_at: new Date(),
    updated_at: new Date(),
  } as User;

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

  const mockReservation: Reservation = {
    id: 'reservation-uuid',
    id_sequencial: 1,
    session_id: 'session-uuid',
    session_id_sequencial: 1,
    user_id: 'user-uuid',
    user_id_sequencial: 1,
    expires_at: new Date(),
    status: ReservationStatus.PENDING,
    idempotency_key: 'idem-key',
    created_at: new Date(),
    updated_at: new Date(),
  } as Reservation;

  beforeEach(async () => {
    const mockReservationsRepo = {
      findById: jest.fn(),
      findByIdempotencyKey: jest.fn(),
      findByUserId: jest.fn().mockResolvedValue([]),
      findExpiredPending: jest.fn().mockResolvedValue([]),
      findReservationSeatsByReservationId: jest.fn().mockResolvedValue([]),
      createWithSeats: jest.fn().mockResolvedValue(mockReservation),
      updateStatus: jest.fn().mockResolvedValue(undefined),
    };

    const mockSessionsRepo = {
      findById: jest.fn(),
    };

    const mockUsersRepo = {
      findById: jest.fn(),
    };

    const mockSeatsRepo = {
      findBySeatNumbers: jest.fn().mockResolvedValue([mockSeat]),
    };

    const mockLockService = {
      acquireLock: jest.fn().mockResolvedValue('lock-value'),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    };

    const mockCacheService = {
      get: jest.fn().mockResolvedValue(null),
      set: jest.fn().mockResolvedValue(undefined),
      del: jest.fn().mockResolvedValue(undefined),
    };

    const mockKafkaProducer = {
      publish: jest.fn().mockResolvedValue(undefined),
    };

    const mockConfigService = {
      get: jest.fn((key: string) => {
        if (key === 'RESERVATION_EXPIRATION_SECONDS') return '30';
        if (key === 'reservation.expirationSeconds') return 30;
        return undefined;
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservationsService,
        { provide: ReservationsRepository, useValue: mockReservationsRepo },
        { provide: SessionsRepository, useValue: mockSessionsRepo },
        { provide: UsersRepository, useValue: mockUsersRepo },
        { provide: SeatsRepository, useValue: mockSeatsRepo },
        { provide: DistributedLockService, useValue: mockLockService },
        { provide: CacheService, useValue: mockCacheService },
        { provide: KafkaProducerService, useValue: mockKafkaProducer },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<ReservationsService>(ReservationsService);
    reservationsRepository = module.get(ReservationsRepository) as jest.Mocked<ReservationsRepository>;
    sessionsRepository = module.get(SessionsRepository) as jest.Mocked<SessionsRepository>;
    usersRepository = module.get(UsersRepository) as jest.Mocked<UsersRepository>;
    seatsRepository = module.get(SeatsRepository) as jest.Mocked<SeatsRepository>;
    lockService = module.get(DistributedLockService) as jest.Mocked<DistributedLockService>;
    cacheService = module.get(CacheService) as jest.Mocked<CacheService>;
    kafkaProducer = module.get(KafkaProducerService) as jest.Mocked<KafkaProducerService>;
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    const dto: CreateReservationDto = {
      sessionId: 'session-uuid',
      userId: 'user-uuid',
      seatNumbers: ['A1'],
    };
    const idempotencyKey = 'idem-key';

    it('deve retornar cache quando idempotency key está em cache', async () => {
      cacheService.get.mockResolvedValue(mockReservation);
      const result = await service.create(dto, idempotencyKey);
      expect(result).toEqual(mockReservation);
      expect(cacheService.get).toHaveBeenCalledWith(`idempotency:${idempotencyKey}`);
      expect(reservationsRepository.createWithSeats).not.toHaveBeenCalled();
    });

    it('deve retornar reserva existente quando idempotency key já existe no banco', async () => {
      cacheService.get.mockResolvedValue(null);
      reservationsRepository.findByIdempotencyKey.mockResolvedValue(mockReservation);
      const result = await service.create(dto, idempotencyKey);
      expect(result).toEqual(mockReservation);
      expect(cacheService.set).toHaveBeenCalledWith(
        `idempotency:${idempotencyKey}`,
        mockReservation,
        120,
      );
    });

    it('deve lançar NotFoundException quando sessão não existe', async () => {
      cacheService.get.mockResolvedValue(null);
      reservationsRepository.findByIdempotencyKey.mockResolvedValue(null);
      sessionsRepository.findById.mockResolvedValue(null);
      await expect(service.create(dto, idempotencyKey)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.create(dto, idempotencyKey)).rejects.toThrow(
        'Sessão com id session-uuid não encontrada',
      );
    });

    it('deve lançar NotFoundException quando usuário não existe', async () => {
      cacheService.get.mockResolvedValue(null);
      reservationsRepository.findByIdempotencyKey.mockResolvedValue(null);
      sessionsRepository.findById.mockResolvedValue(mockSession);
      usersRepository.findById.mockResolvedValue(null);
      await expect(service.create(dto, idempotencyKey)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.create(dto, idempotencyKey)).rejects.toThrow(
        'Usuário com id user-uuid não encontrado',
      );
    });

    it('deve lançar BadRequestException quando seatNumbers está vazio', async () => {
      cacheService.get.mockResolvedValue(null);
      reservationsRepository.findByIdempotencyKey.mockResolvedValue(null);
      sessionsRepository.findById.mockResolvedValue(mockSession);
      usersRepository.findById.mockResolvedValue(mockUser);
      await expect(
        service.create({ ...dto, seatNumbers: [] }, idempotencyKey),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.create({ ...dto, seatNumbers: [] }, idempotencyKey),
      ).rejects.toThrow('Pelo menos um assento deve ser selecionado');
    });

    it('deve criar reserva com sucesso quando dados válidos', async () => {
      cacheService.get.mockResolvedValue(null);
      reservationsRepository.findByIdempotencyKey.mockResolvedValue(null);
      sessionsRepository.findById.mockResolvedValue(mockSession);
      usersRepository.findById.mockResolvedValue(mockUser);
      seatsRepository.findBySeatNumbers.mockResolvedValue([mockSeat]);

      const result = await service.create(dto, idempotencyKey);
      expect(result).toEqual(mockReservation);
      expect(lockService.acquireLock).toHaveBeenCalled();
      expect(reservationsRepository.createWithSeats).toHaveBeenCalled();
      expect(cacheService.set).toHaveBeenCalledWith(
        `idempotency:${idempotencyKey}`,
        mockReservation,
        120,
      );
      expect(kafkaProducer.publish).toHaveBeenCalledWith('reservation-created', expect.any(Object));
      expect(lockService.releaseLock).toHaveBeenCalled();
    });
  });

  describe('findById', () => {
    it('deve retornar reserva quando encontrada', async () => {
      reservationsRepository.findById.mockResolvedValue(mockReservation);
      const result = await service.findById('reservation-uuid');
      expect(result).toEqual(mockReservation);
    });

    it('deve lançar NotFoundException quando não encontrada', async () => {
      reservationsRepository.findById.mockResolvedValue(null);
      await expect(service.findById('inexistente')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.findById('inexistente')).rejects.toThrow(
        'Reserva com id inexistente não encontrada',
      );
    });
  });

  describe('findByUserId', () => {
    it('deve retornar lista de reservas do usuário', async () => {
      reservationsRepository.findByUserId.mockResolvedValue([mockReservation]);
      const result = await service.findByUserId('user-uuid');
      expect(result).toEqual([mockReservation]);
    });
  });

  describe('expireReservations', () => {
    it('não chama updateStatus quando não há reservas expiradas', async () => {
      reservationsRepository.findExpiredPending.mockResolvedValue([]);
      await service.expireReservations();
      expect(reservationsRepository.findExpiredPending).toHaveBeenCalled();
      expect(reservationsRepository.updateStatus).not.toHaveBeenCalled();
    });
  });
});
