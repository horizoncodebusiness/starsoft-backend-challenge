import { Injectable, NotFoundException, BadRequestException, Inject, forwardRef } from '@nestjs/common';
import { SeatsRepository } from './seats.repository';
import { SessionsRepository } from '../sessions/sessions.repository';
import { Seat } from './entities/seat.entity';
import { CreateSeatsDto } from './dto/create-seats.dto';
import {
  SeatAvailabilityDto,
  SeatStatus,
  SeatsAvailabilityResponseDto,
} from './dto/seat-availability.dto';
import { ReservationsRepository } from '../reservations/reservations.repository';
import { SalesRepository } from '../sales/sales.repository';
import { ReservationStatus } from '../reservations/entities/reservation.entity';
import { CacheService } from '../cache/cache.service';

@Injectable()
export class SeatsService {
  constructor(
    private seatsRepository: SeatsRepository,
    private sessionsRepository: SessionsRepository,
    @Inject(forwardRef(() => ReservationsRepository))
    private reservationsRepository: ReservationsRepository,
    @Inject(forwardRef(() => SalesRepository))
    private salesRepository: SalesRepository,
    private cacheService: CacheService,
  ) {}

  async create(sessionId: string, createSeatsDto: CreateSeatsDto): Promise<Seat[]> {
    const session = await this.sessionsRepository.findById(sessionId);

    if (!session) {
      throw new NotFoundException(`Sessão com id ${sessionId} não encontrada`);
    }

    if (createSeatsDto.seats.length < 16) {
      throw new BadRequestException('Mínimo de 16 assentos por sessão');
    }

    return this.seatsRepository.createMany(
      sessionId,
      session.id_sequencial,
      createSeatsDto.seats,
    );
  }

  async findBySessionId(sessionId: string): Promise<Seat[]> {
    return this.seatsRepository.findBySessionId(sessionId);
  }

  async getAvailability(sessionId: string): Promise<SeatsAvailabilityResponseDto> {
    const cacheKey = `seats:availability:${sessionId}`;
    const cached = await this.cacheService.get<SeatsAvailabilityResponseDto>(cacheKey);

    if (cached) {
      return cached;
    }

    const seats = await this.seatsRepository.findBySessionId(sessionId);
    const seatIds = seats.map((s) => s.id);

    const reservations = await this.reservationsRepository.checkSeatsAvailability(seatIds);
    const sales = await this.salesRepository.findBySessionId(sessionId);

    const soldSeatIds = new Set<string>();
    for (const sale of sales) {
      const saleReservationSeats =
        await this.reservationsRepository.findReservationSeatsByReservationId(
          sale.reservation_id,
        );
      saleReservationSeats.forEach((rs) => soldSeatIds.add(rs.seat_id));
    }

    const reservedSeatMap = new Map<string, Date>();
    for (const reservation of reservations) {
      const reservationData = await this.reservationsRepository.findById(
        reservation.reservation_id,
      );
      if (reservationData) {
        reservedSeatMap.set(reservation.seat_id, reservationData.expires_at);
      }
    }

    const availability: SeatAvailabilityDto[] = seats.map((seat) => {
      if (soldSeatIds.has(seat.id)) {
        return {
          seatNumber: seat.seat_number,
          status: SeatStatus.SOLD,
        };
      }

      const reservedUntil = reservedSeatMap.get(seat.id);
      if (reservedUntil) {
        return {
          seatNumber: seat.seat_number,
          status: SeatStatus.RESERVED,
          reservedUntil: reservedUntil.toISOString(),
        };
      }

      return {
        seatNumber: seat.seat_number,
        status: SeatStatus.AVAILABLE,
      };
    });

    const response: SeatsAvailabilityResponseDto = { seats: availability };

    await this.cacheService.set(cacheKey, response, 1);

    return response;
  }

  async findBySeatNumbers(
    sessionId: string,
    seatNumbers: string[],
  ): Promise<Seat[]> {
    const seats = await this.seatsRepository.findBySeatNumbers(
      sessionId,
      seatNumbers,
    );

    if (seats.length !== seatNumbers.length) {
      throw new NotFoundException(
        'Alguns assentos não foram encontrados para esta sessão',
      );
    }

    return seats;
  }
}
