export class ReservationCreatedEvent {
  reservationId: string;
  sessionId: string;
  userId: string;
  seatIds: string[];
  expiresAt: string;
  timestamp: string;
}
