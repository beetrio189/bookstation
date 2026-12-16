import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { RequiredNoteDto } from './required-note.dto';
import {
  IsPlanDescription,
  IsPlanLimit,
  IsPlanName,
  IsPlanPrice,
  IsPlanWeight,
} from './plan-fields';

/**
 * Admin thêm gói trả phí. Tên gói cũng là tên hiển thị, trùng tên gói khác (kể cả
 * Free) được miễn khác thời hạn. Số phải gửi dạng number trong JSON, chuỗi "6" bị từ chối.
 */
export class CreatePlanDto extends RequiredNoteDto {
  @IsPlanName()
  name: string;

  // Service kiểm tiếp: phải nằm trong danh sách nhân viên kinh doanh cài (settings)
  @Max(120, { message: 'Thời hạn tối đa 120 tháng' })
  @Min(1, { message: 'Thời hạn tối thiểu 1 tháng' })
  @IsInt({ message: 'Thời hạn phải là số nguyên' })
  durationMonths: number;

  @IsPlanDescription()
  @IsOptional()
  description?: string;

  @IsPlanPrice()
  price: number;

  @IsPlanLimit('Số sách tối đa')
  bookLimit: number;

  @IsPlanLimit('Số biên tập viên tối đa')
  editorLimit: number;

  @IsPlanWeight()
  featuredWeight: number;
}
