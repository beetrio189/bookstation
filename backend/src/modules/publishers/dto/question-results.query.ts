import { IsOptional, IsUUID } from 'class-validator';

/** Câu tự luận: lần đầu không gửi afterId, cuộn tiếp thì gửi next.afterId. Câu chọn bỏ qua. */
export class QuestionResultsQuery {
  @IsOptional()
  @IsUUID('all', { message: 'Vị trí trang không hợp lệ' })
  afterId?: string;
}
