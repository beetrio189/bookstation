import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

// Mỗi độc giả một đánh giá cho mỗi sách (unique (user_id, book_id))
@Entity('book_reviews')
export class BookReview {
  // uuidv7: xếp theo id cũng là xếp theo thời điểm viết
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ name: 'book_id', type: 'uuid' })
  bookId: string;

  // 1–5 sao
  @Column({ type: 'smallint' })
  rating: number;

  // Văn bản thuần; không có lời bình (hoặc chỉ toàn dấu cách) thì null
  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
