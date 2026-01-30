import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Reservation, ReservationStatus } from './entities/reservation.entity';
import { ReservationSeat } from './entities/reservation-seat.entity';

@Injectable()
export class ReservationsRepository {
  private readonly logger = new Logger(ReservationsRepository.name);

  constructor(
    @InjectRepository(Reservation)
    private reservationRepository: Repository<Reservation>,
    @InjectRepository(ReservationSeat)
    private reservationSeatRepository: Repository<ReservationSeat>,
    private dataSource: DataSource,
  ) {}

  async findById(id: string): Promise<Reservation | null> {
    return this.reservationRepository.findOne({
      where: { id },
      relations: ['reservationSeats'],
    });
  }

  async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<Reservation | null> {
    return this.reservationRepository.findOne({
      where: { idempotency_key: idempotencyKey },
    });
  }

  async findByUserId(userId: string): Promise<Reservation[]> {
    return this.reservationRepository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async findExpiredPending(): Promise<Reservation[]> {
    try {
      return await this.reservationRepository
        .createQueryBuilder('reservation')
        .where('reservation.status = :status', { status: ReservationStatus.PENDING })
        .andWhere('reservation.expires_at < NOW()')
        .andWhere(
          "reservation.created_at < NOW() - INTERVAL '5 seconds'",
        )
        .getMany();
    } catch (error) {
      if (error.code === '42P01') {
        return [];
      }
      throw error;
    }
  }

  async checkSeatsAvailability(seatIds: string[]): Promise<ReservationSeat[]> {
    return this.reservationSeatRepository
      .createQueryBuilder('rs')
      .innerJoin('rs.reservation', 'r')
      .where('rs.seat_id IN (:...seatIds)', { seatIds })
      .andWhere('r.status = :status', { status: ReservationStatus.PENDING })
      .andWhere('r.expires_at > NOW()')
      .getMany();
  }

  async createWithSeats(
    sessionId: string,
    sessionIdSequencial: number,
    userId: string,
    userIdSequencial: number,
    seatIds: string[],
    seatIdsSequencial: number[],
    expiresAt: Date,
    idempotencyKey: string,
  ): Promise<Reservation> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction('SERIALIZABLE');

    try {
      const sortedSeatIds = [...seatIds].sort();

      const lockKey = `${sessionId}:${sortedSeatIds.join(',')}`;
      const hex = Buffer.from(lockKey, 'utf8').toString('hex').slice(0, 16).padEnd(16, '0');
      const lockKeyBigint = BigInt('0x' + hex);
      await queryRunner.manager.query(
        `SELECT pg_advisory_xact_lock(1), pg_advisory_xact_lock($1::bigint)`,
        [lockKeyBigint.toString()],
      );

      await queryRunner.manager.query(
        `SELECT id FROM seats WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE`,
        [sortedSeatIds],
      );

      const existingReservations = await queryRunner.manager.query(
        `SELECT rs.seat_id 
         FROM reservation_seats rs
         INNER JOIN reservations r ON rs.reservation_id = r.id
         WHERE rs.seat_id = ANY($1::uuid[])
         AND r.status = $2
         AND r.expires_at > NOW()
         FOR UPDATE`,
        [sortedSeatIds, ReservationStatus.PENDING],
      );

      if (existingReservations.length > 0) {
        const reservedSeatIds = existingReservations.map((row: { seat_id: string }) => row.seat_id);
        const duplicateError = new Error('Seats already reserved') as Error & {
          reservedSeatIds: string[];
        };
        duplicateError.reservedSeatIds = reservedSeatIds;
        throw duplicateError;
      }

      const reservation = queryRunner.manager.create(Reservation, {
        session_id: sessionId,
        session_id_sequencial: sessionIdSequencial,
        user_id: userId,
        user_id_sequencial: userIdSequencial,
        expires_at: expiresAt,
        status: ReservationStatus.PENDING,
        idempotency_key: idempotencyKey,
      });

      const savedReservation = await queryRunner.manager.save(reservation);

      const reservationSeats = seatIds.map((seatId, index) =>
        queryRunner.manager.create(ReservationSeat, {
          reservation_id: savedReservation.id,
          reservation_id_sequencial: savedReservation.id_sequencial,
          seat_id: seatId,
          seat_id_sequencial: seatIdsSequencial[index],
        }),
      );

      await queryRunner.manager.save(reservationSeats);
      await queryRunner.commitTransaction();
      
      return savedReservation;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      
      if ((error as Error & { reservedSeatIds?: string[] }).reservedSeatIds) {
        throw error;
      }
      
      const errorCode = (error as { code?: string })?.code;
      if (errorCode === '23505') {
        this.logger.debug(
          `Database constraint violation | session: ${sessionId} | seats: ${seatIds.join(', ')} | constraint: unique seat_id`,
        );
        const duplicateError = new Error('Seats already reserved') as Error & {
          reservedSeatIds: string[];
        };
        duplicateError.reservedSeatIds = seatIds;
        throw duplicateError;
      }
      if (errorCode === '40001') {
        const duplicateError = new Error('Seats already reserved') as Error & {
          reservedSeatIds: string[];
        };
        duplicateError.reservedSeatIds = seatIds;
        throw duplicateError;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Database error creating reservation | session: ${sessionId} | user: ${userId} | error: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );
      
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async updateStatus(
    reservationId: string,
    status: ReservationStatus,
  ): Promise<void> {
    if (status === ReservationStatus.EXPIRED) {
      await this.reservationSeatRepository.delete({
        reservation_id: reservationId,
      });
    }
    await this.reservationRepository.update(reservationId, { status });
  }

  async findReservationSeatsByReservationId(
    reservationId: string,
  ): Promise<ReservationSeat[]> {
    return this.reservationSeatRepository.find({
      where: { reservation_id: reservationId },
    });
  }
}
