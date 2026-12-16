import { api } from "@/lib/api";

// Thống kê: /publisher/stats (chỉ chủ NXB) và /admin/stats (chỉ admin).
// BE bỏ trường null: sách chưa có ảnh bìa thì thiếu coverPublicId.

export type StatsUnit = "day" | "week" | "month" | "year";

export type RatingDistribution = Record<"1" | "2" | "3" | "4" | "5", number>;

// Một cột của biểu đồ: start/end là ngày thật (YYYY-MM-DD) đã cắt theo from/to
export interface StatsBucket {
  start: string;
  end: string;
}

export interface StatsTimeline<T> {
  unit: StatsUnit;
  buckets: (StatsBucket & T)[];
}

export interface PublisherStatsOverview {
  // Ngày tạo NXB (giờ VN): ngày sớm nhất được chọn
  createdOn: string;
  books: { active: number; hidden: number };
  reviews: { count: number; average: number; distribution: RatingDistribution };
}

export interface TopBook {
  id: string;
  title: string;
  status: "active" | "hidden";
  views: number;
}

export interface PublisherBookStats {
  id: string;
  title: string;
  slug: string;
  status: "active" | "hidden";
  coverPublicId?: string;
  createdAt: string;
  ratingCount: number;
  ratingAvg: number;
  distribution: RatingDistribution;
}

export interface StatsReview {
  id: string;
  rating: number;
  comment: string;
  createdAt: string;
  updatedAt: string;
  user: { id: string; name: string; avatarPublicId?: string };
}

export interface StatsReviewPage {
  reviews: StatsReview[];
  next?: { afterId: string };
}

type CountedRole = "reader" | "editor" | "moderator" | "sales" | "admin";

export interface AdminStatsOverview {
  users: Record<CountedRole, { active: number; locked: number }>;
  publishers: { active: number; locked: number; suspended: number };
}

// Ngày bắt đầu hệ thống: cận dưới và mốc "Tất cả" của admin (khớp BE STATS_START_DATE)
export const ADMIN_STATS_START = "2026-01-01";

export interface DateRange {
  from: string;
  to: string;
}

export type RangePreset = "7d" | "30d" | "12m" | "all" | "custom";

export const RANGE_PRESETS: { value: RangePreset; label: string }[] = [
  { value: "7d", label: "7 ngày gần nhất" },
  { value: "30d", label: "30 ngày gần nhất" },
  { value: "12m", label: "12 tháng gần nhất" },
  { value: "all", label: "Tất cả" },
  { value: "custom", label: "Tùy chọn" },
];

// Ngày theo giờ VN dạng YYYY-MM-DD (en-CA ra đúng dạng này)
export const vietnamDate = (value: Date | string = new Date()) =>
  new Date(value).toLocaleDateString("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
  });

// Cộng ngày trên chuỗi YYYY-MM-DD, tính theo UTC để không lệch múi giờ
const addDays = (date: string, days: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

const addMonths = (date: string, months: number) => {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCMonth(value.getUTCMonth() + months);
  return value.toISOString().slice(0, 10);
};

/**
 * Khoảng ngày của một mốc có sẵn, tính tới hôm nay; không lùi quá `min` (ngày tạo
 * NXB/sách, admin là 01/01/2026). "12 tháng" = 12 tháng tính cả tháng này.
 */
export function presetRange(
  preset: Exclude<RangePreset, "custom">,
  min: string,
): DateRange {
  const to = vietnamDate();
  const from =
    preset === "7d"
      ? addDays(to, -6)
      : preset === "30d"
        ? addDays(to, -29)
        : preset === "12m"
          ? `${addMonths(to, -11).slice(0, 7)}-01`
          : min;

  return { from: from < min ? min : from, to };
}

const toQuery = (range: DateRange) =>
  new URLSearchParams({ from: range.from, to: range.to }).toString();

export const fetchPublisherOverview = () =>
  api<PublisherStatsOverview>("/publisher/stats/overview", { auth: true });

export const fetchPublisherTimeline = (range: DateRange) =>
  api<StatsTimeline<{ views: number }>>(
    `/publisher/stats/timeline?${toQuery(range)}`,
    { auth: true },
  );

export const fetchTopBooks = (range: DateRange) =>
  api<{ books: TopBook[] }>(`/publisher/stats/top-books?${toQuery(range)}`, {
    auth: true,
  });

export const fetchBookStats = (id: string) =>
  api<PublisherBookStats>(`/publisher/stats/books/${encodeURIComponent(id)}`, {
    auth: true,
  });

export const fetchBookTimeline = (id: string, range: DateRange) =>
  api<StatsTimeline<{ views: number; newReviews: number }>>(
    `/publisher/stats/books/${encodeURIComponent(id)}/timeline?${toQuery(range)}`,
    { auth: true },
  );

export async function fetchBookStatsReviews(
  id: string,
  afterId?: string,
): Promise<StatsReviewPage> {
  const query = afterId ? `?${new URLSearchParams({ afterId })}` : "";
  const { reviews, next } = await api<Partial<StatsReviewPage>>(
    `/publisher/stats/books/${encodeURIComponent(id)}/reviews${query}`,
    { auth: true },
  );

  return { reviews: reviews ?? [], next };
}

export const fetchAdminOverview = () =>
  api<AdminStatsOverview>("/admin/stats/overview", { auth: true });

export const fetchAdminTimeline = (range: DateRange) =>
  api<StatsTimeline<{ newReaders: number }>>(
    `/admin/stats/timeline?${toQuery(range)}`,
    { auth: true },
  );

const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const fullDate = (date: string) => `${dayMonth(date)}/${date.slice(0, 4)}`;

// Nhãn ngắn dưới trục x: "03/12", "T12/2026", "2026"
export function bucketLabel(bucket: StatsBucket, unit: StatsUnit) {
  if (unit === "day" || unit === "week") return dayMonth(bucket.start);
  if (unit === "month") {
    return `T${Number(bucket.start.slice(5, 7))}/${bucket.start.slice(0, 4)}`;
  }
  return bucket.start.slice(0, 4);
}

// Nhãn đầy đủ trong tooltip: một ngày, hoặc "01/12/2026 – 07/12/2026"
export const bucketTitle = (bucket: StatsBucket) =>
  bucket.start === bucket.end
    ? fullDate(bucket.start)
    : `${fullDate(bucket.start)} – ${fullDate(bucket.end)}`;
