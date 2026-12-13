import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('banned_words')
export class BannedWord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Đã qua cleanText, unique
  @Column({ type: 'varchar', length: 50 })
  word: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
