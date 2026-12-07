import { createFileRoute } from "@tanstack/react-router";
import { isDateOnly } from "@/components/admin/report-parts";
import type { ReportStatus, ReportTargetType } from "@/lib/reports";
import { REPORT_STATUSES } from "@/lib/reports";
import { ReportsList } from "./-reports-list";

export type AdminReportType = Exclude<ReportTargetType, "books">;

export interface AdminReportsSearch {
  page?: number;
  type?: AdminReportType;
  status?: ReportStatus;
  from?: string;
  to?: string;
}

const TYPES: AdminReportType[] = ["book_reviews", "users", "publishers"];

// Trang và bộ lọc nằm trên URL: bấm Quay lại từ chi tiết vẫn về đúng chỗ
export const Route = createFileRoute("/admin/reports/")({
  validateSearch: (search: Record<string, unknown>): AdminReportsSearch => {
    const page = Number(search.page);
    const from = isDateOnly(search.from) ? search.from : undefined;
    const to = isDateOnly(search.to) ? search.to : undefined;

    return {
      page: Number.isInteger(page) && page > 1 ? page : undefined,
      type: TYPES.includes(search.type as AdminReportType)
        ? (search.type as AdminReportType)
        : undefined,
      status: REPORT_STATUSES.includes(search.status as ReportStatus)
        ? (search.status as ReportStatus)
        : undefined,
      from,
      // Ngày kết thúc trước ngày bắt đầu (sửa tay URL): bỏ
      to: from && to && to < from ? undefined : to,
    };
  },
  head: () => ({ meta: [{ title: "Khiếu nại | BookStation" }] }),
  component: ReportsList,
});
