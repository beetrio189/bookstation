import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { SubscriptionStatus } from '../../../utils/enums/subscription-status.enum';

/**
 * Một lần nhân viên kinh doanh cấp gói cho NXB (thanh toán làm ngoài hệ thống). Gói hiện tại của NXB
 * là dòng active còn hạn (period_ends_at > now()); không có thì là gói Free.
 */
@Entity('subscriptions')
export class Subscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // NULL khi NXB / gói đã bị xóa (ON DELETE SET NULL); lịch sử đọc từ cột snapshot
  @Column({ name: 'publisher_id', type: 'uuid', nullable: true })
  publisherId: string | null;

  @Column({ name: 'plan_id', type: 'uuid', nullable: true })
  planId: string | null;

  // Snapshot lúc cấp
  @Column({ name: 'publisher_name', type: 'varchar', length: 255 })
  publisherName: string;

  @Column({ name: 'plan_name', type: 'varchar', length: 50 })
  planName: string;

  // Thời hạn gói lúc cấp (interval); giữ nguyên kể cả khi period_ends_at bị cắt do gói khác kích hoạt
  @Column({ type: 'interval' })
  duration: string;

  @Column({ name: 'book_limit', type: 'integer' })
  bookLimit: number;

  @Column({ name: 'editor_limit', type: 'integer' })
  editorLimit: number;

  // Snapshot trọng số của gói lúc cấp (hàng "Sách mới từ NXB …")
  @Column({ name: 'featured_weight', type: 'integer', default: 1 })
  featuredWeight: number;

  // Giá gói lúc cấp (VND), đổi plans.price sau này không ảnh hưởng lịch sử
  @Column({ type: 'integer' })
  price: number;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    enumName: 'subscription_status',
  })
  status: SubscriptionStatus;

  @Column({ name: 'period_starts_at', type: 'timestamptz' })
  periodStartsAt: Date;

  @Column({ name: 'period_ends_at', type: 'timestamptz' })
  periodEndsAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
