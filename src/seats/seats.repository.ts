import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { Seat } from './entities/seat.entity';

@Injectable()
export class SeatsRepository {
  constructor(
    @InjectRepository(Seat)
    private repository: Repository<Seat>,
  ) {}

  async createMany(
    sessionId: string,
    sessionIdSequencial: number,
    seats: Array<{ seatNumber: string; rowNumber: string; columnNumber: number }>,
  ): Promise<Seat[]> {
    const seatsToCreate = seats.map((seat) =>
      this.repository.create({
        session_id: sessionId,
        session_id_sequencial: sessionIdSequencial,
        seat_number: seat.seatNumber,
        row_number: seat.rowNumber,
        column_number: seat.columnNumber,
      }),
    );

    return this.repository.save(seatsToCreate);
  }

  async findBySessionId(sessionId: string): Promise<Seat[]> {
    return this.repository.find({
      where: { session_id: sessionId },
      order: { row_number: 'ASC', column_number: 'ASC' },
    });
  }

  async findByIds(seatIds: string[]): Promise<Seat[]> {
    return this.repository.find({
      where: { id: In(seatIds) },
    });
  }

  async findBySeatNumbers(
    sessionId: string,
    seatNumbers: string[],
  ): Promise<Seat[]> {
    return this.repository.find({
      where: {
        session_id: sessionId,
        seat_number: In(seatNumbers),
      },
    });
  }
}
