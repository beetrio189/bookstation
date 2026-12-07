import {
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  ValidateIf,
} from 'class-validator';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Keyset GET /surveys: (ends_at, id) của khảo sát cuối trang trước (BE trả ở `next`,
 * ends_at là chuỗi ISO UTC đủ micro giây). Phải gửi cả hai hoặc không gửi gì (trang đầu).
 * publisherId: chỉ lấy khảo sát của NXB này (tab Khảo sát trang NXB).
 */
export class OpenSurveysQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Nhà xuất bản không hợp lệ' })
  publisherId?: string;

  @ValidateIf((query: OpenSurveysQuery) => query.afterId !== undefined)
  @IsISO8601({ strict: true }, INVALID_POSITION)
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/,
    INVALID_POSITION,
  )
  afterEndsAt?: string;

  @ValidateIf((query: OpenSurveysQuery) => query.afterEndsAt !== undefined)
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
