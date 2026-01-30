import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { SeatsService } from './seats.service';
import { CreateSeatsDto } from './dto/create-seats.dto';
import { Seat } from './entities/seat.entity';
import { SeatsAvailabilityResponseDto } from './dto/seat-availability.dto';

@ApiTags('seats')
@Controller('sessions/:sessionId/seats')
export class SeatsController {
  constructor(private readonly seatsService: SeatsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar assentos para uma sessão' })
  @ApiResponse({ status: 201, description: 'Assentos criados com sucesso', type: [Seat] })
  async create(
    @Param('sessionId') sessionId: string,
    @Body() createSeatsDto: CreateSeatsDto,
  ): Promise<Seat[]> {
    return this.seatsService.create(sessionId, createSeatsDto);
  }

  @Get('availability')
  @ApiOperation({ summary: 'Buscar disponibilidade de assentos em tempo real' })
  @ApiResponse({
    status: 200,
    description: 'Disponibilidade de assentos',
    type: SeatsAvailabilityResponseDto,
  })
  async getAvailability(
    @Param('sessionId') sessionId: string,
  ): Promise<SeatsAvailabilityResponseDto> {
    return this.seatsService.getAvailability(sessionId);
  }
}
