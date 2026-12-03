import { IsOptional, IsUUID } from 'class-validator';

// GET /users/:id/reviews. Trang đầu không gửi afterId
export class UserReviewsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Vị trí trang không hợp lệ' })
  afterId?: string;
}
