import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Generated,
} from 'typeorm';

@Entity('sessions')
export class Session {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Generated('increment')
  @Column({ type: 'bigint', unique: true })
  @Index()
  id_sequencial: number;

  @Column({ type: 'varchar', length: 255 })
  movie_name: string;

  @Column({ type: 'integer' })
  room_number: number;

  @Column({ type: 'timestamp' })
  @Index()
  start_time: Date;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  ticket_price: number;

  @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  updated_at: Date;
}
