import { IsArray, ValidateNested, ArrayMinSize, IsString, IsInt } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

class SeatDto {
  @ApiProperty({ example: 'A1' })
  @IsString()
  seatNumber: string;

  @ApiProperty({ example: 'A' })
  @IsString()
  rowNumber: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  columnNumber: number;
}

export class CreateSeatsDto {
  @ApiProperty({ type: [SeatDto], minItems: 16 })
  @IsArray()
  @ArrayMinSize(16, { message: 'Mínimo de 16 assentos por sessão' })
  @ValidateNested({ each: true })
  @Type(() => SeatDto)
  seats: SeatDto[];
}
