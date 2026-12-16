import { api } from "@/lib/api";

// Khớp GET /api/admin/settings: mỗi role chỉ nhận phần của mình
export interface SalesSettings {
  planDurationMonths: number[];
  subscriptionExpiryReminderDays: number[];
}

export interface ModerationSettings {
  dailyReportLimit: number;
  featuredPublisherCacheMinutes: number;
}

export interface AccountSettings {
  passwordResetDailyLimit: number;
  unverifiedAccountTtlDays: number;
}

export type SettingsView = Partial<
  SalesSettings & ModerationSettings & AccountSettings
> & { updatedAt?: string };

export const fetchSettings = () =>
  api<SettingsView>("/admin/settings", { auth: true });

// Mỗi role một route PUT riêng, gửi đủ các trường của role đó
export const SETTINGS_ROUTE = {
  sales: "/admin/settings/sales",
  moderator: "/admin/settings/moderation",
  admin: "/admin/settings/accounts",
} as const;

// Khớp backend/src/modules/admin/dto/settings.dto.ts
export const SETTING_RULES = {
  planDurationMonths: { min: 1, max: 120, maxItems: 10, unit: "tháng" },
  subscriptionExpiryReminderDays: {
    min: 1,
    max: 365,
    maxItems: 5,
    unit: "ngày",
  },
  dailyReportLimit: { min: 1, max: 1000, unit: "" },
  featuredPublisherCacheMinutes: { min: 1, max: 1440, unit: "phút" },
  passwordResetDailyLimit: { min: 1, max: 20, unit: "" },
  unverifiedAccountTtlDays: { min: 1, max: 90, unit: "ngày" },
} as const;
