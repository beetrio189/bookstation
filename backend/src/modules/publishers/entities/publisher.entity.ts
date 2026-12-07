import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PublisherStatus } from '../../../utils/enums/publisher-status.enum';

@Entity('publishers')
export class Publisher {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  // Tên hiển thị của NXB ở mọi nơi (không dùng users.name)
  @Column({ name: 'publisher_name', type: 'varchar', length: 255 })
  publisherName: string;

  @Column({ type: 'varchar', length: 255 })
  slug: string;

  // public_id trên Cloudinary, FE tự ghép URL (t_logo_small / t_logo_large)
  @Column({ name: 'logo_public_id', type: 'text', nullable: true })
  logoPublicId: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  // Mảng public_id banner trên Cloudinary, theo thứ tự hiện, tối đa 5 (BE kiểm tra)
  @Column({ type: 'jsonb', default: () => "'[]'" })
  banners: string[];

  // Màu nền trang NXB (hex trong bảng màu nhạt cho phép); null = nền mặc định
  @Column({ name: 'theme_color', type: 'varchar', length: 20, nullable: true })
  themeColor: string | null;

  // Tổng lượt đánh giá trên mọi sách của NXB (kể cả sách bị ẩn), cập nhật cùng books.rating_count
  @Column({ name: 'rating_count', type: 'integer', default: 0 })
  ratingCount: number;

  @Column({
    type: 'enum',
    enum: PublisherStatus,
    enumName: 'publisher_status',
    default: PublisherStatus.ACTIVE,
  })
  status: PublisherStatus;

  // Cột generated trong DB: f_unaccent(lower(publisher_name)), có index GIN trigram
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
