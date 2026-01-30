import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { Reservation } from './entities/reservation.entity';
import { CreateReservationDto } from './dto/create-reservation.dto';

describe('ReservationsController', () => {
  let controller: ReservationsController;
  let service: jest.Mocked<ReservationsService>;

  const mockReservation: Reservation = {
    id: 'reservation-uuid',
    id_sequencial: 1,
    session_id: 'session-uuid',
    session_id_sequencial: 1,
    user_id: 'user-uuid',
    user_id_sequencial: 1,
    expires_at: new Date(),
    status: 'PENDING' as const,
    idempotency_key: 'idem-key',
    created_at: new Date(),
    updated_at: new Date(),
  } as Reservation;

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findById: jest.fn(),
      findByUserId: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReservationsController],
      providers: [{ provide: ReservationsService, useValue: mockService }],
    }).compile();

    controller = module.get<ReservationsController>(ReservationsController);
    service = module.get(ReservationsService) as jest.Mocked<ReservationsService>;
  });

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('deve lançar BadRequestException quando Idempotency-Key está ausente', async () => {
      await expect(
        controller.create(
          {
            sessionId: 's',
            userId: 'u',
            seatNumbers: ['A1'],
          } as CreateReservationDto,
          undefined as unknown as string,
        ),
      ).rejects.toThrow(BadRequestException);
      await expect(
        controller.create(
          { sessionId: 's', userId: 'u', seatNumbers: ['A1'] } as CreateReservationDto,
          undefined as unknown as string,
        ),
      ).rejects.toThrow('Header Idempotency-Key é obrigatório');
    });

    it('deve criar reserva quando header e body válidos', async () => {
      const dto: CreateReservationDto = {
        sessionId: 'session-uuid',
        userId: 'user-uuid',
        seatNumbers: ['A1'],
      };
      service.create.mockResolvedValue(mockReservation);
      const result = await controller.create(dto, 'idem-key');
      expect(result).toEqual(mockReservation);
      expect(service.create).toHaveBeenCalledWith(dto, 'idem-key');
    });
  });

  describe('findOne', () => {
    it('deve retornar reserva por id', async () => {
      service.findById.mockResolvedValue(mockReservation);
      const result = await controller.findOne('reservation-uuid');
      expect(result).toEqual(mockReservation);
      expect(service.findById).toHaveBeenCalledWith('reservation-uuid');
    });

    it('deve lançar NotFoundException quando não encontrada', async () => {
      service.findById.mockRejectedValue(
        new NotFoundException('Reservation not found'),
      );
      await expect(controller.findOne('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByUser', () => {
    it('deve retornar lista de reservas do usuário', async () => {
      service.findByUserId.mockResolvedValue([mockReservation]);
      const result = await controller.findByUser('user-uuid');
      expect(result).toEqual([mockReservation]);
      expect(service.findByUserId).toHaveBeenCalledWith('user-uuid');
    });
  });
});
