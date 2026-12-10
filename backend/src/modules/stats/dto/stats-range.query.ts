import { IsISO8601, Matches, ValidateBy } from 'class-validator';
import { vietnamDate } from '../../page-views/page-views.service';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const INVALID_DATE = { message: 'Ngày không hợp lệ' };

/**
 * Khoảng ngày (giờ VN, lấy trọn cả 2 ngày) của các API thống kê theo thời gian.
 * Cận dưới (ngày tạo NXB / sách, 01/01/2026) kiểm tra trong service.
 */
export class StatsRangeQuery {
  @IsISO8601({ strict: true }, INVALID_DATE)
  @Matches(DATE_ONLY, INVALID_DATE)
  from: string;

  @ValidateBy({
    name: 'isNotAfterToday',
    validator: {
      validate: (value: unknown) =>
        (value as string) <= vietnamDate(new Date()),
      defaultMessage: () => 'Ngày kết thúc không được sau hôm nay',
    },
  })
  @ValidateBy({
    name: 'isNotBeforeFrom',
    validator: {
      validate: (value: unknown, args) =>
        (value as string) >= (args?.object as StatsRangeQuery).from,
      defaultMessage: () => 'Ngày kết thúc không được trước ngày bắt đầu',
    },
  })
  @IsISO8601({ strict: true }, INVALID_DATE)
  @Matches(DATE_ONLY, INVALID_DATE)
  to: string;
}
