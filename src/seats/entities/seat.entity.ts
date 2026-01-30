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
import { Session } from '../../sessions/entities/session.entity';

@Entity('seats')
@Unique(['session_id', 'seat_number'])
export class Seat {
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

  @ManyToOne(() => Session)
  @JoinColumn({ name: 'session_id', referencedColumnName: 'id' })
  session: Session;

  @Column({ type: 'varchar', length: 10 })
  seat_number: string;

  @Column({ type: 'varchar', length: 5 })
  row_number: string;

  @Column({ type: 'integer' })
  column_number: number;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;
}
