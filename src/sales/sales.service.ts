import {
  Injectable,
  NotFoundException,
  ConflictException,
  Logger,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { SalesRepository } from './sales.repository';
import { ReservationsRepository } from '../reservations/reservations.repository';
import { SessionsRepository } from '../sessions/sessions.repository';
import { Sale } from './entities/sale.entity';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { DistributedLockService } from '../cache/distributed-lock.service';
import { KafkaProducerService } from '../messaging/kafka/kafka.producer.service';
import { PaymentConfirmedEvent } from '../messaging/events/payment-confirmed.event';

@Injectable()
export class SalesService {
  private readonly logger = new Logger(SalesService.name);

  constructor(
    private salesRepository: SalesRepository,
    @Inject(forwardRef(() => ReservationsRepository))
    private reservationsRepository: ReservationsRepository,
    private sessionsRepository: SessionsRepository,
    private lockService: DistributedLockService,
    private kafkaProducer: KafkaProducerService,
  ) {}

  async confirmPayment(confirmPaymentDto: ConfirmPaymentDto): Promise<Sale> {
    const reservation = await this.reservationsRepository.findById(
      confirmPaymentDto.reservationId,
    );

    if (!reservation) {
      throw new NotFoundException(
        `Reserva com id ${confirmPaymentDto.reservationId} não encontrada`,
      );
    }

    const lockKey = `lock:reservation:${confirmPaymentDto.reservationId}`;
    const lockValue = await this.lockService.acquireLock(lockKey, 5, 1);

    if (!lockValue) {
      throw new ConflictException(
        'Não foi possível obter lock para confirmação de pagamento',
      );
    }

    try {
      const session = await this.sessionsRepository.findById(
        reservation.session_id,
      );

      if (!session) {
        throw new NotFoundException('Sessão não encontrada');
      }

      const totalAmount = session.ticket_price;

      const sale = await this.salesRepository.createFromReservation(
        reservation.id,
        reservation.id_sequencial,
        reservation.session_id,
        reservation.session_id_sequencial,
        reservation.user_id,
        reservation.user_id_sequencial,
        totalAmount,
      );

      const event: PaymentConfirmedEvent = {
        saleId: sale.id,
        reservationId: reservation.id,
        sessionId: reservation.session_id,
        userId: reservation.user_id,
        totalAmount: Number(totalAmount),
        timestamp: new Date().toISOString(),
      };

      await this.kafkaProducer.publish('payment-confirmed', event);

      this.logger.log(`Payment confirmed for reservation ${reservation.id}, sale ${sale.id}`);

      return sale;
    } catch (error) {
      if (error.message === 'Reservation is not pending') {
        throw new ConflictException('Reserva não está pendente');
      }

      if (error.message === 'Reservation has expired') {
        throw new ConflictException('Reserva expirada');
      }

      throw error;
    } finally {
      await this.lockService.releaseLock(lockKey, lockValue);
    }
  }

  async findByUserId(userId: string): Promise<Sale[]> {
    return this.salesRepository.findByUserId(userId);
  }

  async findById(id: string): Promise<Sale> {
    const sale = await this.salesRepository.findById(id);

    if (!sale) {
      throw new NotFoundException(`Venda com id ${id} não encontrada`);
    }

    return sale;
  }
}
