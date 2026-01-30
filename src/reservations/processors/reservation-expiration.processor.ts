import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReservationsService } from '../reservations.service';

@Injectable()
export class ReservationExpirationProcessor {
  private readonly logger = new Logger(ReservationExpirationProcessor.name);

  constructor(private reservationsService: ReservationsService) {}

  @Cron('*/1 * * * * *')
  async handleExpiredReservations() {
    try {
      await this.reservationsService.expireReservations();
    } catch (error) {
      if ((error as { code?: string }).code === '42P01') {
        this.logger.debug(
          'Database tables not yet created, skipping expiration check',
        );
        return;
      }

      this.logger.error(
        `Error in expiration processor: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }
}
