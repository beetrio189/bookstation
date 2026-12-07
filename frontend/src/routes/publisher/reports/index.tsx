import { createFileRoute } from "@tanstack/react-router";
import { isDateOnly } from "@/components/admin/report-parts";
import { REPORT_STATUSES, type ReportStatus } from "@/lib/reports";
import { PublisherReportsList } from "./-reports-list";

export interface PublisherReportsSearch {
  page?: number;
  status?: ReportStatus;
  from?: string;
  to?: string;
}

// Trang và bộ lọc nằm trên URL: bấm Quay lại từ chi tiết vẫn về đúng chỗ
export const Route = createFileRoute("/publisher/reports/")({
  validateSearch: (search: Record<string, unknown>): PublisherReportsSearch => {
    const page = Number(search.page);
    const from = isDateOnly(search.from) ? search.from : undefined;
    const to = isDateOnly(search.to) ? search.to : undefined;

    return {
      page: Number.isInteger(page) && page > 1 ? page : undefined,
      status: REPORT_STATUSES.includes(search.status as ReportStatus)
        ? (search.status as ReportStatus)
        : undefined,
      from,
      to: from && to && to < from ? undefined : to,
    };
  },
  head: () => ({ meta: [{ title: "Khiếu nại | BookStation" }] }),
  component: PublisherReportsList,
});
