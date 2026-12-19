import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TrainingSampleLabel } from '../../../utils/enums/training-sample-label.enum';

@Entity('training_samples')
export class TrainingSample {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  content: string;

  @Column({
    type: 'enum',
    enum: TrainingSampleLabel,
    enumName: 'training_sample_label',
  })
  label: TrainingSampleLabel;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
