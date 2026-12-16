import { RoleCode } from '../../utils/enums/role-code.enum';

export interface SettingValues {
  planDurationMonths: number[];
  subscriptionExpiryReminderDays: number[];
  dailyReportLimit: number;
  featuredPublisherCacheMinutes: number;
  passwordResetDailyLimit: number;
  unverifiedAccountTtlDays: number;
}

export type SettingName = keyof SettingValues;

export const SETTING_KEYS: Record<SettingName, string> = {
  planDurationMonths: 'plan_duration_months',
  subscriptionExpiryReminderDays: 'subscription_expiry_reminder_days',
  dailyReportLimit: 'daily_report_limit',
  featuredPublisherCacheMinutes: 'featured_publisher_cache_minutes',
  passwordResetDailyLimit: 'password_reset_daily_limit',
  unverifiedAccountTtlDays: 'unverified_account_ttl_days',
};

export const SETTING_DEFAULTS: SettingValues = {
  planDurationMonths: [6, 12, 24],
  subscriptionExpiryReminderDays: [30, 14, 7],
  dailyReportLimit: 20,
  featuredPublisherCacheMinutes: 60,
  passwordResetDailyLimit: 3,
  unverifiedAccountTtlDays: 7,
};

export const SETTING_LABELS: Record<SettingName, string> = {
  planDurationMonths: 'Thời hạn gói (tháng)',
  subscriptionExpiryReminderDays: 'Mốc nhắc gói sắp hết hạn (ngày)',
  dailyReportLimit: 'Số khiếu nại mỗi độc giả mỗi ngày',
  featuredPublisherCacheMinutes: 'Đổi NXB nổi bật sau (phút)',
  passwordResetDailyLimit: 'Số lần đặt lại mật khẩu mỗi tài khoản mỗi ngày',
  unverifiedAccountTtlDays: 'Xóa tài khoản chưa xác thực sau (ngày)',
};

export type SettingsRole = RoleCode.SALES | RoleCode.MODERATOR | RoleCode.ADMIN;

export const SETTINGS_BY_ROLE = {
  [RoleCode.SALES]: ['planDurationMonths', 'subscriptionExpiryReminderDays'],
  [RoleCode.MODERATOR]: ['dailyReportLimit', 'featuredPublisherCacheMinutes'],
  [RoleCode.ADMIN]: ['passwordResetDailyLimit', 'unverifiedAccountTtlDays'],
} as const satisfies Record<SettingsRole, readonly SettingName[]>;
