import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Generated,
} from 'typeorm';

export enum ReservationStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  EXPIRED = 'EXPIRED',
}

@Entity('reservations')
export class Reservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Generated('increment')
  @Column({ type: 'bigint', unique: true })
  @Index()
  id_sequencial: number;

  @Column({ type: 'uuid' })
  @Index()
  session_id: string;

  @Column({ type: 'bigint' })
  @Index()
  session_id_sequencial: number;

  @Column({ type: 'uuid' })
  @Index()
  user_id: string;

  @Column({ type: 'bigint' })
  @Index()
  user_id_sequencial: number;

  @Column({ type: 'timestamp' })
  @Index()
  expires_at: Date;

  @Column({
    type: 'enum',
    enum: ReservationStatus,
    default: ReservationStatus.PENDING,
  })
  @Index()
  status: ReservationStatus;

  @Column({ type: 'varchar', length: 255, unique: true })
  @Index()
  idempotency_key: string;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;
}
