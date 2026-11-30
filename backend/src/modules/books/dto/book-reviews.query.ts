import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';

export enum BookReviewSort {
  NEWEST = 'newest',
  OLDEST = 'oldest',
}

/**
 * GET /books/:bookId/reviews. Trang đầu không gửi afterId; đổi sort hoặc rating thì
 * FE tải lại từ đầu (bỏ afterId).
 */
export class BookReviewsQuery {
  @IsOptional()
  @IsIn(Object.values(BookReviewSort), {
    message: 'Kiểu sắp xếp không hợp lệ',
  })
  sort?: BookReviewSort;

  @IsOptional()
  @Min(1, { message: 'Số sao không hợp lệ' })
  @Max(5, { message: 'Số sao không hợp lệ' })
  @IsInt({ message: 'Số sao không hợp lệ' })
  @Type(() => Number)
  rating?: number;

  @IsOptional()
  @IsUUID('all', { message: 'Vị trí trang không hợp lệ' })
  afterId?: string;
}
