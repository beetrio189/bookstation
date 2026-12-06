import { IsISO8601, IsUUID, Matches, ValidateIf } from 'class-validator';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Keyset GET /users/me/surveys: (giờ gửi phiếu, id khảo sát) của khảo sát cuối trang
 * trước (BE trả ở `next`, giờ gửi là chuỗi ISO UTC đủ micro giây). Phải gửi cả hai
 * hoặc không gửi gì (trang đầu).
 */
export class MySurveysQuery {
  @ValidateIf((query: MySurveysQuery) => query.afterId !== undefined)
  @IsISO8601({ strict: true }, INVALID_POSITION)
  @Matches(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/,
    INVALID_POSITION,
  )
  afterSubmittedAt?: string;

  @ValidateIf((query: MySurveysQuery) => query.afterSubmittedAt !== undefined)
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
