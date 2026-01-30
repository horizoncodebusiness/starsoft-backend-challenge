import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';
import { Sale } from './entities/sale.entity';

describe('SalesController', () => {
  let controller: SalesController;
  let service: jest.Mocked<SalesService>;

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
    const mockService = {
      confirmPayment: jest.fn(),
      findByUserId: jest.fn(),
      findById: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SalesController],
      providers: [{ provide: SalesService, useValue: mockService }],
    }).compile();

    controller = module.get<SalesController>(SalesController);
    service = module.get(SalesService) as jest.Mocked<SalesService>;
  });

  it('deve estar definido', () => {
    expect(controller).toBeDefined();
  });

  describe('confirmPayment', () => {
    it('deve confirmar pagamento e retornar venda', async () => {
      service.confirmPayment.mockResolvedValue(mockSale);
      const result = await controller.confirmPayment({
        reservationId: 'reservation-uuid',
      });
      expect(result).toEqual(mockSale);
      expect(service.confirmPayment).toHaveBeenCalledWith({
        reservationId: 'reservation-uuid',
      });
    });

    it('deve propagar NotFoundException', async () => {
      service.confirmPayment.mockRejectedValue(
        new NotFoundException('Reservation not found'),
      );
      await expect(
        controller.confirmPayment({ reservationId: 'x' }),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByUser', () => {
    it('deve retornar vendas do usuário', async () => {
      service.findByUserId.mockResolvedValue([mockSale]);
      const result = await controller.findByUser('user-uuid');
      expect(result).toEqual([mockSale]);
      expect(service.findByUserId).toHaveBeenCalledWith('user-uuid');
    });
  });
});
