import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReportStatus } from '../../../utils/enums/report-status.enum';
import { ReportTargetType } from '../../../utils/enums/report-target-type.enum';

/**
 * Khiếu nại của độc giả. target_id KHÔNG có khóa ngoại (bảng tùy target_type): đích bị
 * xóa thì id vẫn giữ. reporter_id SET NULL khi người gửi bị xóa. reporter_name,
 * target_name là tên lúc gửi. Không có cột người xử lý: xem log report_resolution /
 * report_dismissal (target_id = id khiếu nại).
 */
@Entity('violation_reports')
export class ViolationReport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'reporter_id', type: 'uuid', nullable: true })
  reporterId: string | null;

  @Column({ name: 'reporter_name', type: 'text' })
  reporterName: string;

  @Column({
    name: 'target_type',
    type: 'enum',
    enum: ReportTargetType,
    enumName: 'report_target_type',
  })
  targetType: ReportTargetType;

  @Column({ name: 'target_id', type: 'uuid' })
  targetId: string;

  /**
   * books = tên sách, book_reviews = "<người viết> tại <tên sách>", users = tên độc
   * giả, publishers = tên NXB
   */
  @Column({ name: 'target_name', type: 'text' })
  targetName: string;

  @Column({ type: 'text' })
  description: string;

  @Column({
    type: 'enum',
    enum: ReportStatus,
    enumName: 'report_status',
    default: ReportStatus.PENDING,
  })
  status: ReportStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
