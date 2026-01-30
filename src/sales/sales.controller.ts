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
import { SalesService } from './sales.service';
import { ConfirmPaymentDto } from './dto/confirm-payment.dto';
import { Sale } from './entities/sale.entity';

@ApiTags('payments')
@Controller('payments')
export class SalesController {
  constructor(private readonly salesService: SalesService) {}

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirmar pagamento de uma reserva' })
  @ApiResponse({ status: 200, description: 'Pagamento confirmado com sucesso', type: Sale })
  @ApiResponse({ status: 404, description: 'Reserva não encontrada' })
  @ApiResponse({ status: 409, description: 'Reserva expirada ou já confirmada' })
  async confirmPayment(@Body() confirmPaymentDto: ConfirmPaymentDto): Promise<Sale> {
    return this.salesService.confirmPayment(confirmPaymentDto);
  }

  @Get('users/:userId/sales')
  @ApiOperation({ summary: 'Histórico de compras do usuário' })
  @ApiResponse({ status: 200, description: 'Lista de compras', type: [Sale] })
  async findByUser(@Param('userId') userId: string): Promise<Sale[]> {
    return this.salesService.findByUserId(userId);
  }
}
