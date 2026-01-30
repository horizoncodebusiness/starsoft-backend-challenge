import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SeatsController } from './seats.controller';
import { SeatsService } from './seats.service';
import { Seat } from './entities/seat.entity';
import { CreateSeatsDto } from './dto/create-seats.dto';
import { SeatsAvailabilityResponseDto } from './dto/seat-availability.dto';

describe('SeatsController', () => {
  let controller: SeatsController;
  let service: jest.Mocked<SeatsService>;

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

  const mockSeats: Seat[] = [mockSeat];

  beforeEach(async () => {
    const mockService = {
      create: jest.fn(),
      findBySessionId: jest.fn(),
      getAvailability: jest.fn(),
      findBySeatNumbers: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SeatsController],
      providers: [{ provide: SeatsService, useValue: mockService }],
    }).compile();

    controller = module.get<SeatsController>(SeatsController);
    service = module.get(SeatsService) as jest.Mocked<SeatsService>;
  });

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('create', () => {
    it('deve criar assentos e retornar 201', async () => {
      const dto: CreateSeatsDto = {
        seats: Array.from({ length: 16 }, (_, i) => ({
          seatNumber: `A${i + 1}`,
          rowNumber: 'A',
          columnNumber: i + 1,
        })),
      };
      service.create.mockResolvedValue(mockSeats);
      const result = await controller.create('session-uuid', dto);
      expect(result).toEqual(mockSeats);
      expect(service.create).toHaveBeenCalledWith('session-uuid', dto);
    });
  });

  describe('getAvailability', () => {
    it('deve retornar disponibilidade de assentos', async () => {
      const response: SeatsAvailabilityResponseDto = { seats: [] };
      service.getAvailability.mockResolvedValue(response);
      const result = await controller.getAvailability('session-uuid');
      expect(result).toEqual(response);
      expect(service.getAvailability).toHaveBeenCalledWith('session-uuid');
    });
  });
});
