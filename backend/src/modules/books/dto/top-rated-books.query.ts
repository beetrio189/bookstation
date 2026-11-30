import { Type } from 'class-transformer';
import { IsInt, IsUUID, Matches, Min, ValidateIf } from 'class-validator';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

// Gửi một trong ba tham số vị trí thì phải gửi đủ cả ba
const hasPosition = (query: TopRatedBooksQuery) =>
  query.afterScore !== undefined ||
  query.afterCount !== undefined ||
  query.afterId !== undefined;

/**
 * Keyset GET /books/top-rated: (rating_score, rating_count, id) của cuốn cuối trang
 * trước (BE trả ở `next`). Không gửi gì là trang đầu.
 */
export class TopRatedBooksQuery {
  // Đúng dạng numeric(3,2) trong 0.00–5.00 (BE trả chuỗi, không qua số thực)
  @ValidateIf(hasPosition)
  @Matches(/^([0-4]\.\d{2}|5\.00)$/, INVALID_POSITION)
  afterScore?: string;

  @ValidateIf(hasPosition)
  @Min(0, INVALID_POSITION)
  @IsInt(INVALID_POSITION)
  @Type(() => Number)
  afterCount?: number;

  @ValidateIf(hasPosition)
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
