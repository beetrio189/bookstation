import { formatDateTime } from "@/lib/moderators";

export type SubscriptionStatus = "scheduled" | "active" | "ended" | "cancelled";

// Một lần cấp gói, khớp GET /api/admin/publishers/:id/subscriptions
// và GET /api/publisher/subscription-history
export interface SubscriptionItem {
  id: string;
  planName: string;
  durationMonths: number;
  bookLimit: number;
  editorLimit: number;
  // Số tiền thực thu (0 = tặng gói)
  price: number;
  status: SubscriptionStatus;
  periodStartsAt: string;
  periodEndsAt: string;
  createdAt: string;
}

export interface SubscriptionPage {
  items: SubscriptionItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  scheduled: "Đã hẹn",
  active: "Đang chạy",
  ended: "Đã hết",
  cancelled: "Đã hủy",
};

// Màu nhãn trạng thái theo Figma "NXB / Chi tiết (KDV xem, lịch sử gói)"
export const STATUS_CLASSES: Record<SubscriptionStatus, string> = {
  scheduled: "bg-[#e68c00]/14 text-[#e68c00]",
  active: "bg-primary/14 text-primary",
  ended: "bg-foreground/14 text-foreground",
  cancelled: "bg-[#ff6d6d]/14 text-[#ff6d6d]",
};

// Mã lỗi backend (backend/src/utils/errors/errors.ts, dải 4xxx)
export const SUBSCRIPTION_ERROR_CODES = {
  START_IN_PAST: 4000,
  PLAN_NOT_FOUND: 4001,
  PLAN_NOT_GRANTABLE: 4002,
  NOT_CANCELLABLE: 4003,
  SCHEDULED_EXISTS: 4004,
  NOT_EDITABLE: 4005,
  END_IN_PAST: 4006,
  END_BEFORE_START: 4007,
} as const;

// Khớp backend: giá thực thu 0 – 2 tỷ, mốc trễ tối đa 5 phút vẫn nhận
export const PRICE_MAX = 2_000_000_000;
export const START_GRACE_MS = 5 * 60 * 1000;

// Email NXB gửi tới để đăng ký / đổi gói (thanh toán làm ngoài hệ thống)
export const CONTACT_EMAIL = "lienhe@bookstation-hust.id.vn";

export const periodLabel = (item: SubscriptionItem) =>
  `${formatDateTime(item.periodStartsAt)} — ${formatDateTime(item.periodEndsAt)}`;

// "Pro 6 tháng"
export const subscriptionTitle = (item: SubscriptionItem) =>
  `${item.planName} ${item.durationMonths} tháng`;

/** Ô ngày (yyyy-mm-dd) + ô giờ (HH:mm) theo giờ Việt Nam → chuỗi ISO có múi giờ */
export const toVietnamIso = (date: string, time: string) =>
  `${date}T${time}:00+07:00`;

/** Mốc thời gian → giá trị cho ô ngày + ô giờ, theo giờ Việt Nam */
export function toVietnamInputs(value: Date | string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(value))
      .map(({ type, value: part }) => [type, part]),
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}`,
  };
}

/**
 * Ngày kết thúc dự kiến = bắt đầu + số tháng, theo giờ Việt Nam. Giống Postgres:
 * ngày không có trong tháng đích thì lùi về ngày cuối tháng (31/01 + 1 tháng = 28/02).
 * Chỉ để hiển thị, backend tự tính lại.
 */
export function addMonthsLabel(date: string, time: string, months: number) {
  const [year, month, day] = date.split("-").map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${pad(Math.min(day, lastDay))}/${pad(target.getUTCMonth() + 1)}/${target.getUTCFullYear()} ${time}`;
}
