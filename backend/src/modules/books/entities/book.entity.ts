import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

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

  // Ngày quyết định xuất bản (YYYY-MM-DD), dùng để xếp "Sách mới"
  @Column({ name: 'publishing_decision_date', type: 'date' })
  publishingDecisionDate: string;

  // public_id ảnh bìa trên Cloudinary; FE tự ghép URL kèm cỡ ảnh
  @Column({ name: 'cover_public_id', type: 'text', nullable: true })
  coverPublicId: string | null;

  // Chưa có đánh giá thì 0 (rating_count = 0); numeric của Postgres về JS là chuỗi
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

  // Trung bình Bayes (C·m + rating_avg·rating_count) / (C + rating_count) để xếp
  // "Đánh giá cao nhất"; m, C ở bảng settings, job hằng tuần tính lại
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
