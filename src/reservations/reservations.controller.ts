import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Headers,
  HttpCode,
  HttpStatus,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiHeader } from '@nestjs/swagger';
import { ReservationsService } from './reservations.service';
import { CreateReservationDto } from './dto/create-reservation.dto';
import { Reservation } from './entities/reservation.entity';

@ApiTags('reservations')
@Controller('reservations')
export class ReservationsController {
  constructor(private readonly reservationsService: ReservationsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Criar nova reserva de assentos' })
  @ApiHeader({
    name: 'Idempotency-Key',
    description: 'Chave de idempotência (UUID)',
    required: true,
  })
  @ApiResponse({ status: 201, description: 'Reserva criada com sucesso', type: Reservation })
  @ApiResponse({ status: 409, description: 'Assento já reservado' })
  @ApiResponse({ status: 400, description: 'Dados inválidos' })
  async create(
    @Body() createReservationDto: CreateReservationDto,
    @Headers('idempotency-key') idempotencyKey: string,
  ): Promise<Reservation> {
    if (!idempotencyKey) {
      throw new BadRequestException('Header Idempotency-Key é obrigatório');
    }

    return this.reservationsService.create(createReservationDto, idempotencyKey);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Buscar reserva por ID' })
  @ApiResponse({ status: 200, description: 'Reserva encontrada', type: Reservation })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada' })
  async findOne(@Param('id') id: string): Promise<Reservation> {
    return this.reservationsService.findById(id);
  }

  @Get('users/:userId')
  @ApiOperation({ summary: 'Histórico de reservas do usuário' })
  @ApiResponse({ status: 200, description: 'Lista de reservas', type: [Reservation] })
  async findByUser(@Param('userId') userId: string): Promise<Reservation[]> {
    return this.reservationsService.findByUserId(userId);
  }
}
