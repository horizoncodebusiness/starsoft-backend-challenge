import { Injectable, NotFoundException } from '@nestjs/common';
import { SessionsRepository } from './sessions.repository';
import { Session } from './entities/session.entity';
import { CreateSessionDto } from './dto/create-session.dto';

@Injectable()
export class SessionsService {
  constructor(private sessionsRepository: SessionsRepository) {}

  async create(createSessionDto: CreateSessionDto): Promise<Session> {
    return this.sessionsRepository.create(
      createSessionDto.movieName,
      createSessionDto.roomNumber,
      new Date(createSessionDto.startTime),
      createSessionDto.ticketPrice,
    );
  }

  async findById(id: string): Promise<Session> {
    const session = await this.sessionsRepository.findById(id);

    if (!session) {
      throw new NotFoundException(`Sessão com id ${id} não encontrada`);
    }

    return session;
  }

  async findAll(): Promise<Session[]> {
    return this.sessionsRepository.findAll();
  }
}
