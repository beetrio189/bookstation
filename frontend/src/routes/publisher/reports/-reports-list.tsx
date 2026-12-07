import { ChevronDown, ChevronRight } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Pagination } from "@/components/admin/pagination";
import {
  DateFilter,
  MarkBadge,
  REPORT_ROW_CLASS,
  ReporterName,
  ReportStatusBadge,
} from "@/components/admin/report-parts";
import { api } from "@/lib/api";
import { formatDate } from "@/lib/plans";
import {
  type PublisherReportItem,
  REPORT_STATUS_LABELS,
  REPORT_STATUSES,
  type ReportPage,
  type ReportStatus,
} from "@/lib/reports";
import { cn } from "@/lib/utils";
import type { PublisherReportsSearch } from "./index";

const route = getRouteApi("/publisher/reports/");
const PAGE_SIZE = 20;

const COLUMNS =
  "xl:grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)_minmax(0,1fr)_120px_120px_24px]";

/**
 * Figma "NXB / Khiếu nại / Danh sách (biên tập viên)": khiếu nại về sách của NXB mình
 * (sách đã bị xóa thì không còn hiện), lọc trạng thái và khoảng ngày, mới nhất lên đầu.
 */
export function PublisherReportsList() {
  const { page = 1, status, from, to } = route.useSearch();
  const navigate = route.useNavigate();
  const [result, setResult] = useState<{
    key: string;
    data: ReportPage<PublisherReportItem>;
  }>();
  const key = JSON.stringify([page, status, from, to]);

  useEffect(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      ...(status && { status }),
      ...(from && { from }),
      ...(to && { to }),
    });

    api<ReportPage<PublisherReportItem>>(`/publisher/reports?${params}`, {
      auth: true,
    })
      .then((data) => setResult({ key, data }))
      .catch(() => undefined);
  }, [key, page, status, from, to]);

  const data = result?.data;

  useEffect(() => {
    if (data && data.total > 0 && page > data.totalPages) {
      void navigate({
        search: (prev) => ({ ...prev, page: data.totalPages }),
        replace: true,
      });
    }
  }, [data, page, navigate]);

  const setFilter = (patch: Partial<PublisherReportsSearch>) =>
    void navigate({
      search: (prev) => ({ ...prev, ...patch, page: undefined }),
    });

  const isStale = result?.key !== key;

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Khiếu nại
      </h1>

      <div className="mt-5 flex flex-col gap-4 sm:mt-7 sm:flex-row sm:flex-wrap sm:items-center">
        <label className="relative h-14 w-full shrink-0 sm:w-60">
          <span className="sr-only">Lọc trạng thái</span>
          <select
            value={status ?? ""}
            onChange={(event) =>
              setFilter({
                status: (event.target.value || undefined) as
                  ReportStatus | undefined,
              })
            }
            className="size-full appearance-none rounded-[20px] border-2 border-foreground bg-white/60 pr-12 pl-5 text-lg font-medium outline-none focus:border-primary"
          >
            <option value="">Tất cả trạng thái</option>
            {REPORT_STATUSES.map((item) => (
              <option key={item} value={item}>
                {REPORT_STATUS_LABELS[item]}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-5 size-5.5 -translate-y-1/2" />
        </label>
        <DateFilter
          label="Từ"
          value={from}
          max={to}
          onChange={(value) => setFilter({ from: value })}
        />
        <DateFilter
          label="Đến"
          value={to}
          min={from}
          onChange={(value) => setFilter({ to: value })}
        />
      </div>

      <div
        className={cn(
          "mt-6 overflow-hidden rounded-[20px] bg-white transition-opacity sm:mt-8",
          isStale && data && "opacity-60",
        )}
      >
        <div
          className={cn(
            "hidden h-14 items-center gap-x-4 bg-foreground/4 px-7 text-base font-bold text-foreground/60 xl:grid",
            COLUMNS,
          )}
        >
          <span>Sách</span>
          <span>Người gửi</span>
          <span>Lý do</span>
          <span>Ngày gửi</span>
          <span>Trạng thái</span>
        </div>

        {!data && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            Đang tải...
          </p>
        )}
        {data?.items.length === 0 && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            {status || from || to
              ? "Không có khiếu nại nào khớp với bộ lọc này."
              : "Chưa có khiếu nại nào về sách của nhà xuất bản."}
          </p>
        )}

        {data?.items.map((item) => (
          <Link
            key={item.id}
            to="/publisher/reports/$id"
            params={{ id: item.id }}
            className={cn(REPORT_ROW_CLASS, COLUMNS)}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2.5">
              <span className="min-w-0 text-lg font-bold wrap-anywhere xl:text-[17px]">
                {item.targetName}
              </span>
              {item.bookStatus === "hidden" && (
                <MarkBadge tone="muted">Đang ẩn</MarkBadge>
              )}
              <span className="ml-auto xl:hidden">
                <ReportStatusBadge status={item.status} />
              </span>
            </span>
            <span className="hidden min-w-0 text-[17px] font-semibold wrap-anywhere xl:block">
              <ReporterName item={item} />
            </span>
            <span className="line-clamp-2 min-w-0 text-base font-medium wrap-anywhere text-foreground/80">
              {item.description}
            </span>
            <span className="text-[15px] font-medium text-foreground/60 xl:text-[17px] xl:font-semibold xl:text-foreground">
              <span className="xl:hidden">
                <ReporterName item={item} /> ·{" "}
              </span>
              {formatDate(item.createdAt)}
            </span>
            <span className="hidden xl:block">
              <ReportStatusBadge status={item.status} />
            </span>
            <ChevronRight className="hidden size-5.5 shrink-0 xl:block" />
          </Link>
        ))}
      </div>

      {data && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          totalPages={data.totalPages}
          unit="khiếu nại"
          onChange={(next) =>
            void navigate({
              search: (prev) => ({
                ...prev,
                page: next > 1 ? next : undefined,
              }),
            })
          }
        />
      )}
    </>
  );
}
