export class ReservationExpiredEvent {
  reservationId: string;
  sessionId: string;
  seatIds: string[];
  timestamp: string;
}
