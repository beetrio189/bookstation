import { api } from "@/lib/api";

// Khiếu nại (D.11). BE bỏ trường null.

export type ReportTargetType =
  "books" | "book_reviews" | "users" | "publishers";
export type ReportStatus = "pending" | "resolved" | "dismissed";

export const REPORT_DESCRIPTION_MAX_LENGTH = 1000;

export const REPORT_ERROR_CODES = {
  SELF: 7000,
  DAILY_LIMIT: 7001,
  ALREADY_CLOSED: 7002,
} as const;

// Tiêu đề hộp thoại báo cáo
export const REPORT_DIALOG_TITLES: Record<ReportTargetType, string> = {
  books: "Báo cáo sách",
  book_reviews: "Báo cáo đánh giá",
  users: "Báo cáo độc giả",
  publishers: "Báo cáo nhà xuất bản",
};

// Cột "Loại" và tiêu đề trang chi tiết
export const REPORT_TYPE_LABELS: Record<ReportTargetType, string> = {
  books: "Sách",
  book_reviews: "Đánh giá",
  users: "Độc giả",
  publishers: "NXB",
};

export const REPORT_DETAIL_TITLES: Record<ReportTargetType, string> = {
  books: "Khiếu nại sách",
  book_reviews: "Khiếu nại đánh giá",
  users: "Khiếu nại độc giả",
  publishers: "Khiếu nại nhà xuất bản",
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  pending: "Chờ xử lý",
  resolved: "Đã xử lý",
  dismissed: "Đã bác bỏ",
};

export const REPORT_STATUSES = Object.keys(
  REPORT_STATUS_LABELS,
) as ReportStatus[];

/** POST /reports (chỉ độc giả). Lỗi nghiệp vụ (7000, 7001, 404) màn tự hiện */
export const createReport = (body: {
  targetType: ReportTargetType;
  targetId: string;
  description: string;
}) => api("/reports", { method: "POST", auth: true, body });

export interface ReportListItem {
  id: string;
  targetType: ReportTargetType;
  targetId: string;
  // Tên đích lúc gửi
  targetName: string;
  // Không có = người gửi đã bị xóa
  reporterId?: string;
  reporterName: string;
  description: string;
  status: ReportStatus;
  createdAt: string;
}

export interface ReportPage<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// Người xử lý (lấy từ log), chỉ có khi khiếu nại đã đóng
export interface ReportClosing {
  closedBy?: string;
  closeNote?: string;
  closedAt?: string;
}

// Tình trạng hiện tại của đích (GET /admin/reports/:id)
export type AdminReportTarget =
  | { exists: false }
  | {
      exists: true;
      // users.status của độc giả / chủ NXB
      status?: "active" | "locked";
      publisherStatus?: "active" | "suspended";
      // Chỉ với đánh giá
      rating?: number;
      comment?: string;
      authorId?: string;
      authorName?: string;
      bookTitle?: string;
      bookSlug?: string;
      bookHidden?: boolean;
    };

export interface AdminReportDetail extends ReportListItem, ReportClosing {
  target: AdminReportTarget;
}

export interface PublisherReportItem extends Omit<
  ReportListItem,
  "targetType"
> {
  bookStatus: "active" | "hidden";
}

export type PublisherReportDetail = PublisherReportItem & ReportClosing;
