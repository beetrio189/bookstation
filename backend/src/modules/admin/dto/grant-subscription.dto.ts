import {
  IsDefined,
  IsInt,
  IsISO8601,
  IsUUID,
  Matches,
  Max,
  Min,
} from 'class-validator';
import { RequiredNoteDto } from './required-note.dto';

export const ISO_DATETIME_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d(\.\d{1,3})?)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

export class GrantSubscriptionDto extends RequiredNoteDto {
  @IsUUID('all', { message: 'Gói không hợp lệ' })
  planId: string;

  @IsISO8601({ strict: true }, { message: 'Thời điểm bắt đầu không hợp lệ' })
  @Matches(ISO_DATETIME_WITH_ZONE, {
    message: 'Thời điểm bắt đầu không hợp lệ',
  })
  @IsDefined({ message: 'Vui lòng nhập thời điểm bắt đầu' })
  startsAt: string;

  @Max(2_000_000_000, { message: 'Giá quá lớn' })
  @Min(0, { message: 'Giá không được âm' })
  @IsInt({ message: 'Giá phải là số nguyên' })
  price: number;
}
