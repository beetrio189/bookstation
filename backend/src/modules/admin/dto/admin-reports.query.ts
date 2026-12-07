import { IsIn, IsOptional } from 'class-validator';
import { ReportTargetType } from '../../../utils/enums/report-target-type.enum';
import { ReportsPageQuery } from '../../reports/dto/reports-page.query';

// Khiếu nại sách (books) chỉ ở /publisher/reports
export const ADMIN_REPORT_TYPES = [
  ReportTargetType.BOOK_REVIEWS,
  ReportTargetType.USERS,
  ReportTargetType.PUBLISHERS,
] as const;

export class AdminReportsQuery extends ReportsPageQuery {
  @IsOptional()
  @IsIn(ADMIN_REPORT_TYPES, { message: 'Loại khiếu nại không hợp lệ' })
  type?: (typeof ADMIN_REPORT_TYPES)[number];
}
