import { IsString, IsInt, IsNumber, IsDateString, Min } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateSessionDto {
  @ApiProperty({ example: 'Avengers: Endgame' })
  @IsString()
  movieName: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  roomNumber: number;

  @ApiProperty({ example: '2024-12-25T19:00:00Z' })
  @IsDateString()
  startTime: string;

  @ApiProperty({ example: 25.0 })
  @IsNumber()
  @Min(0)
  ticketPrice: number;
}
