import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

export enum PublisherBooksSort {
  NEWEST = 'newest',
  OLDEST = 'oldest',
  TOP_RATED = 'top-rated',
}

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Con trỏ phải khớp sort: newest/oldest gửi afterDate + afterId, top-rated gửi
 * afterScore + afterCount + afterId; gửi đủ bộ hoặc không gửi gì (trang đầu).
 */
@ValidatorConstraint({ name: 'positionMatchesSort' })
class PositionMatchesSort implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const query = args.object as PublisherBooksPageQuery;
    const hasDate = query.afterDate !== undefined;
    const hasScore = query.afterScore !== undefined;
    const hasCount = query.afterCount !== undefined;
    const hasId = query.afterId !== undefined;

    if (query.sort === PublisherBooksSort.TOP_RATED) {
      return !hasDate && hasScore === hasId && hasCount === hasId;
    }

    return !hasScore && !hasCount && hasDate === hasId;
  }
}

/**
 * GET /publishers/:slug/books. Đổi sort thì FE tải lại từ đầu (bỏ con trỏ);
 * trang sau thì gửi lại nguyên `next` BE trả.
 */
export class PublisherBooksPageQuery {
  @Validate(PositionMatchesSort, INVALID_POSITION)
  @IsIn(Object.values(PublisherBooksSort), {
    message: 'Kiểu sắp xếp không hợp lệ',
  })
  sort: PublisherBooksSort = PublisherBooksSort.NEWEST;

  @IsOptional()
  @IsISO8601({ strict: true }, INVALID_POSITION)
  @Matches(/^\d{4}-\d{2}-\d{2}$/, INVALID_POSITION)
  afterDate?: string;

  @IsOptional()
  @Matches(/^([0-4]\.\d{2}|5\.00)$/, INVALID_POSITION)
  afterScore?: string;

  @IsOptional()
  @Min(0, INVALID_POSITION)
  @IsInt(INVALID_POSITION)
  @Type(() => Number)
  afterCount?: number;

  @IsOptional()
  @IsUUID('all', INVALID_POSITION)
  afterId?: string;
}
