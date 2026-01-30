import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { SeatsController } from './seats.controller';
import { SeatsService } from './seats.service';
import { SeatsRepository } from './seats.repository';
import { Seat } from './entities/seat.entity';
import { SessionsModule } from '../sessions/sessions.module';
import { ReservationsModule } from '../reservations/reservations.module';
import { SalesModule } from '../sales/sales.module';
import { CacheModule } from '../cache/cache.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Seat]),
    SessionsModule,
    forwardRef(() => ReservationsModule),
    forwardRef(() => SalesModule),
    CacheModule,
  ],
  controllers: [SeatsController],
  providers: [SeatsService, SeatsRepository],
  exports: [SeatsService, SeatsRepository],
})
export class SeatsModule {}
