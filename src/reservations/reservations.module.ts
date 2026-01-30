import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReservationsController } from './reservations.controller';
import { ReservationsService } from './reservations.service';
import { ReservationsRepository } from './reservations.repository';
import { Reservation } from './entities/reservation.entity';
import { ReservationSeat } from './entities/reservation-seat.entity';
import { ReservationExpirationProcessor } from './processors/reservation-expiration.processor';
import { SessionsModule } from '../sessions/sessions.module';
import { UsersModule } from '../users/users.module';
import { SeatsModule } from '../seats/seats.module';
import { CacheModule } from '../cache/cache.module';
import { MessagingModule } from '../messaging/messaging.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Reservation, ReservationSeat]),
    SessionsModule,
    UsersModule,
    forwardRef(() => SeatsModule),
    CacheModule,
    MessagingModule,
  ],
  controllers: [ReservationsController],
  providers: [
    ReservationsService,
    ReservationsRepository,
    ReservationExpirationProcessor,
  ],
  exports: [ReservationsService, ReservationsRepository],
})
export class ReservationsModule {}
