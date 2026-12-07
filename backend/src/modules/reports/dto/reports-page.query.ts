import {
  IsEnum,
  IsISO8601,
  IsOptional,
  Matches,
  ValidateBy,
} from 'class-validator';
import { PageQuery } from '../../../utils/dto/page.query';
import { ReportStatus } from '../../../utils/enums/report-status.enum';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_DATE = { message: 'Ngày không hợp lệ' };

/**
 * Danh sách khiếu nại (/admin/reports, /publisher/reports). from, to là ngày theo giờ
 * Việt Nam, lấy trọn cả hai ngày; gửi riêng from hoặc to cũng được.
 */
export class ReportsPageQuery extends PageQuery {
  @IsOptional()
  @IsEnum(ReportStatus, { message: 'Trạng thái không hợp lệ' })
  status?: ReportStatus;

  @IsOptional()
  @IsISO8601({ strict: true }, INVALID_DATE)
  @Matches(DATE_ONLY, INVALID_DATE)
  from?: string;

  @IsOptional()
  @ValidateBy({
    name: 'isNotBeforeFrom',
    validator: {
      validate: (value: unknown, args) => {
        const { from } = args?.object as ReportsPageQuery;

        return from === undefined || (value as string) >= from;
      },
      defaultMessage: () => 'Ngày kết thúc không được trước ngày bắt đầu',
    },
  })
  @IsISO8601({ strict: true }, INVALID_DATE)
  @Matches(DATE_ONLY, INVALID_DATE)
  to?: string;
}
