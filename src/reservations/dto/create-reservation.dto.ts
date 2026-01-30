import { IsUUID, IsArray, ArrayMinSize, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class CreateReservationDto {
  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsUUID(undefined, { message: 'sessionId deve ser um UUID válido' })
  sessionId: string;

  @ApiProperty({ example: '550e8400-e29b-41d4-a716-446655440001' })
  @IsUUID(undefined, { message: 'userId deve ser um UUID válido' })
  userId: string;

  @ApiProperty({ example: ['A1', 'A2'], type: [String] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Informe pelo menos um assento' })
  @IsString({ each: true })
  seatNumbers: string[];
}
