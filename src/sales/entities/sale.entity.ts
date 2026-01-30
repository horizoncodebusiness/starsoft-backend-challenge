import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  Generated,
  Unique,
} from 'typeorm';

@Entity('sales')
export class Sale {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Generated('increment')
  @Column({ type: 'bigint', unique: true })
  @Index()
  id_sequencial: number;

  @Column({ type: 'uuid', unique: true })
  @Index()
  reservation_id: string;

  @Column({ type: 'bigint', unique: true })
  @Index()
  reservation_id_sequencial: number;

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

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  total_amount: number;

  @Column({ type: 'timestamp' })
  payment_confirmed_at: Date;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;
}
