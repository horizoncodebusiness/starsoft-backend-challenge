import { ApiProperty } from '@nestjs/swagger';

export enum SeatStatus {
  AVAILABLE = 'AVAILABLE',
  RESERVED = 'RESERVED',
  SOLD = 'SOLD',
}

export class SeatAvailabilityDto {
  @ApiProperty({ example: 'A1' })
  seatNumber: string;

  @ApiProperty({ enum: SeatStatus, example: SeatStatus.AVAILABLE })
  status: SeatStatus;

  @ApiProperty({ example: '2024-12-25T19:00:00Z', required: false })
  reservedUntil?: string;
}

export class SeatsAvailabilityResponseDto {
  @ApiProperty({ type: [SeatAvailabilityDto] })
  seats: SeatAvailabilityDto[];
}
