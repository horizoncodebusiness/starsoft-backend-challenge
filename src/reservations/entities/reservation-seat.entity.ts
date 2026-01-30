import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Generated,
  Unique,
} from 'typeorm';
import { Reservation } from './reservation.entity';
import { Seat } from '../../seats/entities/seat.entity';

@Entity('reservation_seats')
@Unique(['seat_id'])
export class ReservationSeat {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Generated('increment')
  @Column({ type: 'bigint', unique: true })
  @Index()
  id_sequencial: number;

  @Column({ type: 'uuid' })
  @Index()
  reservation_id: string;

  @Column({ type: 'bigint' })
  @Index()
  reservation_id_sequencial: number;

  @ManyToOne(() => Reservation)
  @JoinColumn({ name: 'reservation_id', referencedColumnName: 'id' })
  reservation: Reservation;

  @Column({ type: 'uuid' })
  @Index()
  seat_id: string;

  @Column({ type: 'bigint' })
  @Index()
  seat_id_sequencial: number;

  @ManyToOne(() => Seat)
  @JoinColumn({ name: 'seat_id', referencedColumnName: 'id' })
  seat: Seat;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;
}
