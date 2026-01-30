import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Sale } from './entities/sale.entity';
import { Reservation, ReservationStatus } from '../reservations/entities/reservation.entity';

@Injectable()
export class SalesRepository {
  constructor(
    @InjectRepository(Sale)
    private repository: Repository<Sale>,
    @InjectRepository(Reservation)
    private reservationRepository: Repository<Reservation>,
    private dataSource: DataSource,
  ) {}

  async createFromReservation(
    reservationId: string,
    reservationIdSequencial: number,
    sessionId: string,
    sessionIdSequencial: number,
    userId: string,
    userIdSequencial: number,
    totalAmount: number,
  ): Promise<Sale> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const reservation = await queryRunner.manager.findOne(Reservation, {
        where: { id: reservationId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!reservation) {
        throw new Error('Reservation not found');
      }

      if (reservation.status !== ReservationStatus.PENDING) {
        throw new Error('Reservation is not pending');
      }

      if (new Date(reservation.expires_at) <= new Date()) {
        throw new Error('Reservation has expired');
      }

      await queryRunner.manager.update(
        Reservation,
        { id: reservationId },
        { status: ReservationStatus.CONFIRMED },
      );

      const sale = queryRunner.manager.create(Sale, {
        reservation_id: reservationId,
        reservation_id_sequencial: reservationIdSequencial,
        session_id: sessionId,
        session_id_sequencial: sessionIdSequencial,
        user_id: userId,
        user_id_sequencial: userIdSequencial,
        total_amount: totalAmount,
        payment_confirmed_at: new Date(),
      });

      const savedSale = await queryRunner.manager.save(sale);

      await queryRunner.commitTransaction();

      return savedSale;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async findByUserId(userId: string): Promise<Sale[]> {
    return this.repository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async findById(id: string): Promise<Sale | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findBySessionId(sessionId: string): Promise<Sale[]> {
    return this.repository.find({
      where: { session_id: sessionId },
    });
  }
}
