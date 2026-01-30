import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesRepository } from './sales.repository';
import { ReservationsRepository } from '../reservations/reservations.repository';
import { SessionsRepository } from '../sessions/sessions.repository';
import { DistributedLockService } from '../cache/distributed-lock.service';
import { KafkaProducerService } from '../messaging/kafka/kafka.producer.service';
import { Sale } from './entities/sale.entity';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { Reservation, ReservationStatus } from '../reservations/entities/reservation.entity';
import { Session } from '../sessions/entities/session.entity';

describe('SalesService', () => {
  let service: SalesService;
  let salesRepository: jest.Mocked<SalesRepository>;
  let reservationsRepository: jest.Mocked<ReservationsRepository>;
  let sessionsRepository: jest.Mocked<SessionsRepository>;
  let lockService: jest.Mocked<DistributedLockService>;
  let kafkaProducer: jest.Mocked<KafkaProducerService>;

  const mockReservation: Reservation = {
    id: 'reservation-uuid',
    id_sequencial: 1,
    session_id: 'session-uuid',
    session_id_sequencial: 1,
    user_id: 'user-uuid',
    user_id_sequencial: 1,
    expires_at: new Date(),
    status: ReservationStatus.PENDING,
    idempotency_key: 'key',
    created_at: new Date(),
    updated_at: new Date(),
  } as Reservation;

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

  const mockSale: Sale = {
    id: 'sale-uuid',
    id_sequencial: 1,
    reservation_id: 'reservation-uuid',
    reservation_id_sequencial: 1,
    session_id: 'session-uuid',
    session_id_sequencial: 1,
    user_id: 'user-uuid',
    user_id_sequencial: 1,
    total_amount: 25,
    payment_confirmed_at: new Date(),
    created_at: new Date(),
  } as Sale;

  beforeEach(async () => {
    const mockSalesRepo = {
      createFromReservation: jest.fn().mockResolvedValue(mockSale),
      findByUserId: jest.fn().mockResolvedValue([]),
      findById: jest.fn(),
    };

    const mockReservationsRepo = {
      findById: jest.fn(),
    };

    const mockSessionsRepo = {
      findById: jest.fn(),
    };

    const mockLockService = {
      acquireLock: jest.fn().mockResolvedValue('lock-value'),
      releaseLock: jest.fn().mockResolvedValue(undefined),
    };

    const mockKafkaProducer = {
      publish: jest.fn().mockResolvedValue(undefined),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalesService,
        { provide: SalesRepository, useValue: mockSalesRepo },
        { provide: ReservationsRepository, useValue: mockReservationsRepo },
        { provide: SessionsRepository, useValue: mockSessionsRepo },
        { provide: DistributedLockService, useValue: mockLockService },
        { provide: KafkaProducerService, useValue: mockKafkaProducer },
      ],
    }).compile();

    service = module.get<SalesService>(SalesService);
    salesRepository = module.get(SalesRepository) as jest.Mocked<SalesRepository>;
    reservationsRepository = module.get(ReservationsRepository) as jest.Mocked<ReservationsRepository>;
    sessionsRepository = module.get(SessionsRepository) as jest.Mocked<SessionsRepository>;
    lockService = module.get(DistributedLockService) as jest.Mocked<DistributedLockService>;
    kafkaProducer = module.get(KafkaProducerService) as jest.Mocked<KafkaProducerService>;
  });

  it('deve estar definido', () => {
    expect(service).toBeDefined();
  });

  describe('confirmPayment', () => {
    const dto: ConfirmPaymentDto = { reservationId: 'reservation-uuid' };

    it('deve lançar NotFoundException quando reserva não existe', async () => {
      reservationsRepository.findById.mockResolvedValue(null);
      await expect(service.confirmPayment(dto)).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.confirmPayment(dto)).rejects.toThrow(
        'Reserva com id reservation-uuid não encontrada',
      );
    });

    it('deve lançar ConflictException quando não consegue lock', async () => {
      reservationsRepository.findById.mockResolvedValue(mockReservation);
      lockService.acquireLock.mockResolvedValue(null);
      await expect(service.confirmPayment(dto)).rejects.toThrow(
        ConflictException,
      );
      await expect(service.confirmPayment(dto)).rejects.toThrow(
        'Não foi possível obter lock para confirmação de pagamento',
      );
    });

    it('deve confirmar pagamento com sucesso', async () => {
      reservationsRepository.findById.mockResolvedValue(mockReservation);
      sessionsRepository.findById.mockResolvedValue(mockSession);
      salesRepository.createFromReservation.mockResolvedValue(mockSale);

      const result = await service.confirmPayment(dto);
      expect(result).toEqual(mockSale);
      expect(salesRepository.createFromReservation).toHaveBeenCalled();
      expect(kafkaProducer.publish).toHaveBeenCalledWith(
        'payment-confirmed',
        expect.any(Object),
      );
      expect(lockService.releaseLock).toHaveBeenCalled();
    });
  });

  describe('findByUserId', () => {
    it('deve retornar vendas do usuário', async () => {
      salesRepository.findByUserId.mockResolvedValue([mockSale]);
      const result = await service.findByUserId('user-uuid');
      expect(result).toEqual([mockSale]);
    });
  });

  describe('findById', () => {
    it('deve retornar venda por id', async () => {
      salesRepository.findById.mockResolvedValue(mockSale);
      const result = await service.findById('sale-uuid');
      expect(result).toEqual(mockSale);
    });

    it('deve lançar NotFoundException quando não encontrada', async () => {
      salesRepository.findById.mockResolvedValue(null);
      await expect(service.findById('inexistente')).rejects.toThrow(
        NotFoundException,
      );
      await expect(service.findById('inexistente')).rejects.toThrow(
        'Venda com id inexistente não encontrada',
      );
    });
  });
});
