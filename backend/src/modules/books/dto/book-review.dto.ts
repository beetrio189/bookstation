import { Transform } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const REVIEW_COMMENT_MAX_LENGTH = 5000;

export class BookReviewDto {
  @Min(1, { message: 'Số sao không hợp lệ' })
  @Max(5, { message: 'Số sao không hợp lệ' })
  @IsInt({ message: 'Số sao không hợp lệ' })
  rating: number;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MaxLength(REVIEW_COMMENT_MAX_LENGTH, { message: 'Lời bình quá dài' })
  @IsString({ message: 'Lời bình không hợp lệ' })
  @IsOptional()
  comment?: string;
}
