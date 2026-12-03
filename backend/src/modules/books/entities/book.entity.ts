import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BookStatus } from '../../../utils/enums/book-status.enum';

export enum ContributorRole {
  AUTHOR = 'author',
  TRANSLATOR = 'translator',
  EDITOR = 'editor',
  ILLUSTRATOR = 'illustrator',
}

export interface Contributor {
  name: string;
  role: ContributorRole;
}

@Entity('books')
export class Book {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'publisher_id', type: 'uuid' })
  publisherId: string;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 255 })
  slug: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'jsonb' })
  contributors: Contributor[];

  @Column({ name: 'publishing_decision_date', type: 'date' })
  publishingDecisionDate: string;

  @Column({ name: 'cover_public_id', type: 'text', nullable: true })
  coverPublicId: string | null;

  @Column({
    type: 'enum',
    enum: BookStatus,
    enumName: 'book_status',
    default: BookStatus.ACTIVE,
  })
  status: BookStatus;

  @Column({
    name: 'rating_avg',
    type: 'numeric',
    precision: 3,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  ratingAvg: number;

  @Column({ name: 'rating_count', type: 'integer', default: 0 })
  ratingCount: number;

  @Column({ name: 'rating_sum', type: 'integer', default: 0 })
  ratingSum: number;

  @Column({
    name: 'rating_score',
    type: 'numeric',
    precision: 3,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  ratingScore: number;

  @Column({
    name: 'search_text',
    type: 'text',
    insert: false,
    update: false,
    select: false,
  })
  searchText: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
