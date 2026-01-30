import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import { ReservationsRepository } from './reservations.repository';
import { Reservation, ReservationStatus } from './entities/reservation.entity';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { SessionsRepository } from '../sessions/sessions.repository';
import { UsersRepository } from '../users/users.repository';
import { SeatsRepository } from '../seats/seats.repository';
import { DistributedLockService } from '../cache/distributed-lock.service';
import { CacheService } from '../cache/cache.service';
import { KafkaProducerService } from '../messaging/kafka/kafka.producer.service';
import { ReservationCreatedEvent } from '../messaging/events/reservation-created.event';
import { ReservationExpiredEvent } from '../messaging/events/reservation-expired.event';
import { SeatReleasedEvent } from '../messaging/events/seat-released.event';

@Injectable()
export class ReservationsService {
  private readonly logger = new Logger(ReservationsService.name);
  private readonly reservationExpirationSeconds: number;
  private readonly lockTtlSeconds: number;
  private readonly lockMaxRetries: number;

  constructor(
    private reservationsRepository: ReservationsRepository,
    private sessionsRepository: SessionsRepository,
    private usersRepository: UsersRepository,
    private seatsRepository: SeatsRepository,
    private lockService: DistributedLockService,
    private cacheService: CacheService,
    private kafkaProducer: KafkaProducerService,
    private configService: ConfigService,
  ) {
    this.reservationExpirationSeconds = parseInt(
      this.configService.get<string>('RESERVATION_EXPIRATION_SECONDS', '30'),
      10,
    );
    this.lockTtlSeconds = this.configService.get<number>(
      'reservation.lockTtlSeconds',
      10,
    );
    this.lockMaxRetries = this.configService.get<number>(
      'reservation.lockMaxRetries',
      5,
    );
  }

  async create(
    createReservationDto: CreateReservationDto,
    idempotencyKey: string,
  ): Promise<Reservation> {
    const cachedResult = await this.cacheService.get<Reservation>(
      `idempotency:${idempotencyKey}`,
    );

    if (cachedResult) {
      this.logger.debug(`Returning cached reservation for idempotency key ${idempotencyKey}`);
      return cachedResult;
    }

    const existingReservation =
      await this.reservationsRepository.findByIdempotencyKey(idempotencyKey);

    if (existingReservation) {
      await this.cacheService.set(
        `idempotency:${idempotencyKey}`,
        existingReservation,
        120,
      );
      return existingReservation;
    }

    const session = await this.sessionsRepository.findById(
      createReservationDto.sessionId,
    );

    if (!session) {
      throw new NotFoundException(
        `Sessão com id ${createReservationDto.sessionId} não encontrada`,
      );
    }

    const user = await this.usersRepository.findById(createReservationDto.userId);

    if (!user) {
      throw new NotFoundException(
        `Usuário com id ${createReservationDto.userId} não encontrado`,
      );
    }

    if (createReservationDto.seatNumbers.length === 0) {
      throw new BadRequestException('Pelo menos um assento deve ser selecionado');
    }

    const sortedSeatNumbers = [...createReservationDto.seatNumbers].sort();

    const seats = await this.seatsRepository.findBySeatNumbers(
      createReservationDto.sessionId,
      sortedSeatNumbers,
    );

    if (seats.length !== sortedSeatNumbers.length) {
      throw new NotFoundException(
        'Alguns assentos não foram encontrados para esta sessão',
      );
    }

    const lockKeys = seats.map(
      (seat) => `lock:seat:${seat.id}:session:${createReservationDto.sessionId}`,
    );
    const acquiredLocks: Array<{ key: string; value: string }> = [];

    try {
      for (const lockKey of lockKeys) {
        const lockValue = await this.lockService.acquireLock(
          lockKey,
          this.lockTtlSeconds,
          this.lockMaxRetries,
        );

        if (!lockValue) {
          throw new ConflictException(
            'Não foi possível obter lock para reserva do assento',
          );
        }

        acquiredLocks.push({ key: lockKey, value: lockValue });
      }

      const expiresAt = new Date(
        Date.now() + this.reservationExpirationSeconds * 1000,
      );

      let reservation: Reservation;
      try {
        reservation = await this.reservationsRepository.createWithSeats(
          session.id,
          session.id_sequencial,
          user.id,
          user.id_sequencial,
          seats.map((s) => s.id),
          seats.map((s) => s.id_sequencial),
          expiresAt,
          idempotencyKey,
        );
      } catch (error) {
        const errorMessage = error.message || String(error);
        const errorCode = (error as { code?: string })?.code;
        
        if (
          (errorMessage.includes('Seats already reserved') ||
            errorCode === '23505') &&
          (error as Error & { reservedSeatIds?: string[] }).reservedSeatIds
        ) {
          const reservedSeatIds =
            (error as Error & { reservedSeatIds?: string[] }).reservedSeatIds || [];
          if (reservedSeatIds.length > 0) {
            const reservedSeats = seats.filter((s) => reservedSeatIds.includes(s.id));
            throw new ConflictException(
              `Assento(s) já reservado(s): ${reservedSeats.map((s) => s.seat_number).join(', ')}`,
            );
          }
          throw new ConflictException('Assento(s) já reservado(s)');
        }
        
        if (errorCode === '23505') {
          throw new ConflictException(
            `Assento(s) já reservado(s): ${seats.map((s) => s.seat_number).join(', ')}`,
          );
        }
        
        throw error;
      }

      await this.cacheService.set(
        `idempotency:${idempotencyKey}`,
        reservation,
        120,
      );

      for (const seat of seats) {
        await this.cacheService.del(
          `seat:available:${seat.id}:session:${createReservationDto.sessionId}`,
        );
      }

      const event: ReservationCreatedEvent = {
        reservationId: reservation.id,
        sessionId: session.id,
        userId: user.id,
        seatIds: seats.map((s) => s.id),
        expiresAt: expiresAt.toISOString(),
        timestamp: new Date().toISOString(),
      };

      try {
        await this.kafkaProducer.publish('reservation-created', event);
      } catch (kafkaError) {
        this.logger.warn(`Failed to publish Kafka event: ${kafkaError.message}`);
      }

      this.logger.log(
        `Reservation created | id: ${reservation.id} | user: ${user.id} | session: ${session.id} | seats: ${seats.map(s => s.seat_number).join(', ')} | expiresAt: ${expiresAt.toISOString()}`,
      );

      return reservation;
    } finally {
      for (const lock of acquiredLocks) {
        await this.lockService.releaseLock(lock.key, lock.value);
      }
    }
  }

  async findById(id: string): Promise<Reservation> {
    const reservation = await this.reservationsRepository.findById(id);

    if (!reservation) {
      throw new NotFoundException(`Reserva com id ${id} não encontrada`);
    }

    return reservation;
  }

  async findByUserId(userId: string): Promise<Reservation[]> {
    return this.reservationsRepository.findByUserId(userId);
  }

  async expireReservations(): Promise<void> {
    try {
      const expiredReservations =
        await this.reservationsRepository.findExpiredPending();

      if (expiredReservations.length === 0) {
        return;
      }

      for (const reservation of expiredReservations) {
        const lockKey = `lock:reservation:${reservation.id}`;
        const lockValue = await this.lockService.acquireLock(lockKey, 5, 1);

        if (!lockValue) {
          this.logger.debug(
            `Lock acquisition failed | reservation: ${reservation.id} | session: ${reservation.session_id} | skipping expiration`,
          );
          continue;
        }

        const reservationSeats =
          await this.reservationsRepository.findReservationSeatsByReservationId(
            reservation.id,
          );
        const seatIds = reservationSeats.map((rs) => rs.seat_id);

        try {
          await this.reservationsRepository.updateStatus(
            reservation.id,
            ReservationStatus.EXPIRED,
          );

          const expiredEvent: ReservationExpiredEvent = {
            reservationId: reservation.id,
            sessionId: reservation.session_id,
            seatIds,
            timestamp: new Date().toISOString(),
          };
          try {
            await this.kafkaProducer.publish('reservation-expired', expiredEvent);
          } catch (kafkaError) {
            this.logger.warn(
              `Failed to publish reservation-expired: ${(kafkaError as Error).message}`,
            );
          }

          for (const seatId of seatIds) {
            const seatReleasedEvent: SeatReleasedEvent = {
              seatId,
              sessionId: reservation.session_id,
              timestamp: new Date().toISOString(),
            };
            try {
              await this.kafkaProducer.publish(
                'seat-released',
                seatReleasedEvent,
              );
            } catch (kafkaError) {
              this.logger.warn(
                `Failed to publish seat-released: ${(kafkaError as Error).message}`,
              );
            }
          }

          this.logger.debug(
            `Reservation expired | id: ${reservation.id} | session: ${reservation.session_id} | user: ${reservation.user_id}`,
          );
        } catch (error) {
          const errorMessage =
            error instanceof Error ? error.message : String(error);
          this.logger.error(
            `Failed to expire reservation | id: ${reservation.id} | session: ${reservation.session_id} | error: ${errorMessage}`,
            error instanceof Error ? error.stack : undefined,
          );
        } finally {
          await this.lockService.releaseLock(lockKey, lockValue);
        }
      }
    } catch (error) {
      if ((error as { code?: string }).code === '42P01') {
        return;
      }

      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Error processing expired reservations | error: ${errorMessage}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
