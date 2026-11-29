import { IsISO8601, IsUUID, Matches, ValidateIf } from 'class-validator';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Keyset GET /books/newest: (ngày QĐXB, id) của cuốn cuối trang trước (BE trả ở
 * `next`). Phải gửi cả hai hoặc không gửi gì (trang đầu).
 */
export class NewestBooksQuery {
  @ValidateIf((query: NewestBooksQuery) => query.afterId !== undefined)
  @IsISO8601({ strict: true }, INVALID_POSITION)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, INVALID_POSITION)
  afterDate?: string;

  @ValidateIf((query: NewestBooksQuery) => query.afterDate !== undefined)
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
