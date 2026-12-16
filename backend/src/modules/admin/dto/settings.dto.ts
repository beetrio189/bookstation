import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsInt,
  Max,
  Min,
} from 'class-validator';

export class SalesSettingsDto {
  @Max(120, { each: true, message: 'Thời hạn gói tối đa 120 tháng' })
  @Min(1, { each: true, message: 'Thời hạn gói tối thiểu 1 tháng' })
  @IsInt({ each: true, message: 'Thời hạn gói phải là số nguyên' })
  @ArrayUnique({ message: 'Thời hạn gói bị trùng' })
  @ArrayMaxSize(10, { message: 'Tối đa 10 thời hạn gói' })
  @ArrayMinSize(1, { message: 'Cần ít nhất 1 thời hạn gói' })
  @IsArray({ message: 'Thời hạn gói không hợp lệ' })
  planDurationMonths: number[];

  @Max(365, { each: true, message: 'Mốc nhắc tối đa 365 ngày' })
  @Min(1, { each: true, message: 'Mốc nhắc tối thiểu 1 ngày' })
  @IsInt({ each: true, message: 'Mốc nhắc phải là số nguyên' })
  @ArrayUnique({ message: 'Mốc nhắc bị trùng' })
  @ArrayMaxSize(5, { message: 'Tối đa 5 mốc nhắc' })
  @ArrayMinSize(1, { message: 'Cần ít nhất 1 mốc nhắc' })
  @IsArray({ message: 'Mốc nhắc không hợp lệ' })
  subscriptionExpiryReminderDays: number[];
}

export class ModerationSettingsDto {
  @Max(1000, { message: 'Số khiếu nại mỗi ngày tối đa 1.000' })
  @Min(1, { message: 'Số khiếu nại mỗi ngày tối thiểu 1' })
  @IsInt({ message: 'Số khiếu nại mỗi ngày phải là số nguyên' })
  dailyReportLimit: number;

  @Max(1440, { message: 'Thời gian đổi NXB nổi bật tối đa 1.440 phút' })
  @Min(1, { message: 'Thời gian đổi NXB nổi bật tối thiểu 1 phút' })
  @IsInt({ message: 'Thời gian đổi NXB nổi bật phải là số nguyên' })
  featuredPublisherCacheMinutes: number;
}

export class AccountSettingsDto {
  @Max(20, { message: 'Số lần đặt lại mật khẩu tối đa 20' })
  @Min(1, { message: 'Số lần đặt lại mật khẩu tối thiểu 1' })
  @IsInt({ message: 'Số lần đặt lại mật khẩu phải là số nguyên' })
  passwordResetDailyLimit: number;

  @Max(90, { message: 'Số ngày giữ tài khoản chưa xác thực tối đa 90' })
  @Min(1, { message: 'Số ngày giữ tài khoản chưa xác thực tối thiểu 1' })
  @IsInt({ message: 'Số ngày giữ tài khoản chưa xác thực phải là số nguyên' })
  unverifiedAccountTtlDays: number;
}
