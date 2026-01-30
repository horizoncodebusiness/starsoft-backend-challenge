export class PaymentConfirmedEvent {
  saleId: string;
  reservationId: string;
  sessionId: string;
  userId: string;
  totalAmount: number;
  timestamp: string;
}
