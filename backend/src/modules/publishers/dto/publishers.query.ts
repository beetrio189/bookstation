import { Type } from 'class-transformer';
import { IsInt, IsUUID, Min, ValidateIf } from 'class-validator';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Keyset GET /publishers: (rating_count, id) của NXB cuối trang trước (BE trả ở
 * `next`). Phải gửi cả hai hoặc không gửi gì (trang đầu).
 */
export class PublishersQuery {
  @ValidateIf((query: PublishersQuery) => query.afterId !== undefined)
  @Min(0, INVALID_POSITION)
  @IsInt(INVALID_POSITION)
  @Type(() => Number)
  afterCount?: number;

  @ValidateIf((query: PublishersQuery) => query.afterCount !== undefined)
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
