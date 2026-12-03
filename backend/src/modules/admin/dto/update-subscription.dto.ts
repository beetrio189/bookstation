import { IsDefined, IsISO8601, Matches } from 'class-validator';
import { ISO_DATETIME_WITH_ZONE } from './grant-subscription.dto';
import { RequiredNoteDto } from './required-note.dto';

// PUT gửi đủ cả hai mốc; gói đang chạy thì startsAt bị bỏ qua
export class UpdateSubscriptionDto extends RequiredNoteDto {
  @IsISO8601({ strict: true }, { message: 'Thời điểm bắt đầu không hợp lệ' })
  @Matches(ISO_DATETIME_WITH_ZONE, {
    message: 'Thời điểm bắt đầu không hợp lệ',
  })
  @IsDefined({ message: 'Vui lòng nhập thời điểm bắt đầu' })
  startsAt: string;

  @IsISO8601({ strict: true }, { message: 'Thời điểm kết thúc không hợp lệ' })
  @Matches(ISO_DATETIME_WITH_ZONE, {
    message: 'Thời điểm kết thúc không hợp lệ',
  })
  @IsDefined({ message: 'Vui lòng nhập thời điểm kết thúc' })
  endsAt: string;
}
