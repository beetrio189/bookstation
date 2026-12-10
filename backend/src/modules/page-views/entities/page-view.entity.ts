import { Column, Entity, PrimaryColumn } from 'typeorm';
import { PageViewTargetType } from '../../../utils/enums/page-view-target-type.enum';

/**
 * Lượt xem trang NXB / trang sách theo ngày (giờ VN). target_id KHÔNG có khóa ngoại:
 * xóa sách / NXB thì service xóa luôn các dòng của nó. views = số lượt ghé thăm
 * (cùng người xem cùng trang cách nhau dưới 30 phút chỉ tính 1), đổ từ Redis mỗi 6 tiếng.
 */
@Entity('page_views')
export class PageView {
  @PrimaryColumn({
    name: 'target_type',
    type: 'enum',
    enum: PageViewTargetType,
    enumName: 'page_view_target_type',
  })
  targetType: PageViewTargetType;

  @PrimaryColumn({ name: 'target_id', type: 'uuid' })
  targetId: string;

  @PrimaryColumn({ type: 'date' })
  date: string;

  @Column({ type: 'integer' })
  views: number;
}
