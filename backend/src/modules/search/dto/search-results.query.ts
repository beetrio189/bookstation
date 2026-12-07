import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { isPrefixSearch } from '../search-mode';
import { SearchQuery } from './search.query';

const INVALID_POSITION = { message: 'Vị trí trang không hợp lệ' };

/**
 * Con trỏ phải khớp chế độ tìm (theo độ dài từ khóa): 1–2 ký tự (tiền tố) gửi
 * afterText + afterId; từ 3 ký tự (trigram) gửi afterScore + afterCount + afterId.
 * Gửi đủ bộ hoặc không gửi gì (trang đầu).
 */
@ValidatorConstraint({ name: 'positionMatchesMode' })
class PositionMatchesMode implements ValidatorConstraintInterface {
  validate(_value: unknown, args: ValidationArguments): boolean {
    const query = args.object as SearchResultsQuery;
    const hasText = query.afterText !== undefined;
    const hasScore = query.afterScore !== undefined;
    const hasCount = query.afterCount !== undefined;
    const hasId = query.afterId !== undefined;

    if (typeof query.q === 'string' && isPrefixSearch(query.q)) {
      return !hasScore && !hasCount && hasText === hasId;
    }

    return !hasText && hasScore === hasId && hasCount === hasId;
  }
}

/** GET /search/books và /search/publishers: từ khóa + vị trí trang (BE trả ở `next`) */
export class SearchResultsQuery extends SearchQuery {
  // Kiểm tra cả bộ con trỏ ở q (luôn có) để bắt cả trường hợp thiếu afterId
  @Validate(PositionMatchesMode, INVALID_POSITION)
  declare q: string;

  @IsUUID('all', INVALID_POSITION)
  @IsOptional()
  afterId?: string;

  // search_text của dòng cuối trang trước (chế độ tiền tố)
  @IsOptional()
  @MaxLength(20000, INVALID_POSITION)
  @IsString(INVALID_POSITION)
  afterText?: string;

  // Điểm word_similarity (kiểu real) dạng chữ như DB in ra, BE ép lại về real khi so
  @IsOptional()
  @Matches(/^(0(\.\d{1,9})?|1)$/, INVALID_POSITION)
  afterScore?: string;

  // rating_count của dòng cuối trang trước (chế độ trigram)
  @IsOptional()
  @Min(0, INVALID_POSITION)
  @IsInt(INVALID_POSITION)
  @Type(() => Number)
  afterCount?: number;
}
