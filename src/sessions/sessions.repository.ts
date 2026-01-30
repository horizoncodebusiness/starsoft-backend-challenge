import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Session } from './entities/session.entity';

@Injectable()
export class SessionsRepository {
  constructor(
    @InjectRepository(Session)
    private repository: Repository<Session>,
  ) {}

  async create(
    movieName: string,
    roomNumber: number,
    startTime: Date,
    ticketPrice: number,
  ): Promise<Session> {
    const session = this.repository.create({
      movie_name: movieName,
      room_number: roomNumber,
      start_time: startTime,
      ticket_price: ticketPrice,
    });

    return this.repository.save(session);
  }

  async findById(id: string): Promise<Session | null> {
    return this.repository.findOne({ where: { id } });
  }

  async findAll(): Promise<Session[]> {
    return this.repository.find({
      order: { start_time: 'ASC' },
    });
  }
}
