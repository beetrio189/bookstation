import { useEffect, useState } from "react";
import { LineChart } from "@/components/stats/line-chart";
import { RangeSelect, useStatsRange } from "@/components/stats/range-select";
import {
  ChartSkeleton,
  StatCard,
  StatsSection,
} from "@/components/stats/stats-parts";
import { useRangeData } from "@/components/stats/use-range-data";
import { formatNumber } from "@/lib/plans";
import {
  ADMIN_STATS_START,
  fetchAdminOverview,
  fetchAdminTimeline,
  type AdminStatsOverview,
} from "@/lib/stats";
import { cn } from "@/lib/utils";

const ROLE_ROWS = [
  ["reader", "Độc giả"],
  ["editor", "Biên tập viên"],
  ["moderator", "Kiểm duyệt viên"],
  ["sales", "Nhân viên kinh doanh"],
  ["admin", "Admin"],
] as const;

/**
 * Figma "Quản trị / Thống kê (admin)": người dùng theo vai trò + trạng thái, NXB theo
 * trạng thái, độc giả đăng ký mới theo thời gian (từ 01/01/2026).
 */
export function AdminStatsPage() {
  const [overview, setOverview] = useState<AdminStatsOverview>();
  const range = useStatsRange(ADMIN_STATS_START);
  const { data, isStale } = useRangeData(fetchAdminTimeline, range.range);

  useEffect(() => {
    fetchAdminOverview()
      .then(setOverview)
      .catch(() => undefined);
  }, []);

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Thống kê
      </h1>

      <div className="mt-6 flex flex-col gap-8 sm:mt-8">
        <StatsSection title="Người dùng">
          {overview ? (
            <div className="overflow-x-auto rounded-[14px] border border-foreground/10">
              <table className="w-full min-w-100 text-left whitespace-nowrap">
                <thead className="bg-foreground text-white">
                  <tr className="text-base font-bold">
                    <th className="px-4 py-4.5 sm:px-7">Vai trò</th>
                    <th className="sm:w-50 px-4 py-4.5 sm:px-7 text-right">
                      Hoạt động
                    </th>
                    <th className="sm:w-50 px-4 py-4.5 sm:px-7 text-right">
                      Bị khóa
                    </th>
                    <th className="sm:w-50 px-4 py-4.5 sm:px-7 text-right">
                      Tổng
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ROLE_ROWS.map(([role, label]) => {
                    const { active, locked } = overview.users[role];

                    return (
                      <tr
                        key={role}
                        className="border-t border-foreground/8 text-[17px]"
                      >
                        <td className="px-4 py-5 sm:px-7 font-semibold">
                          {label}
                        </td>
                        <td className="px-4 py-5 sm:px-7 text-right font-medium">
                          {formatNumber(active)}
                        </td>
                        <td className="px-4 py-5 sm:px-7 text-right font-medium">
                          {formatNumber(locked)}
                        </td>
                        <td className="px-4 py-5 sm:px-7 text-right font-bold">
                          {formatNumber(active + locked)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="h-60 animate-pulse rounded-xl bg-foreground/5" />
          )}
        </StatsSection>

        <StatsSection title="Nhà xuất bản">
          {overview ? (
            <div className="grid gap-3 sm:grid-cols-3 sm:gap-5">
              <StatCard
                label="Hoạt động"
                value={formatNumber(overview.publishers.active)}
                className="bg-foreground/4"
              />
              <StatCard
                label="Tạm ngưng"
                value={formatNumber(overview.publishers.suspended)}
                className="bg-foreground/4"
              />
              <StatCard
                label="Bị khóa"
                value={formatNumber(overview.publishers.locked)}
                className="bg-foreground/4"
              />
            </div>
          ) : (
            <div className="h-25 animate-pulse rounded-xl bg-foreground/5" />
          )}
        </StatsSection>

        <StatsSection
          title="Độc giả đăng ký mới"
          action={<RangeSelect state={range} />}
        >
          {data ? (
            <div className={cn("transition-opacity", isStale && "opacity-50")}>
              <LineChart
                buckets={data.buckets}
                unit={data.unit}
                series={[
                  {
                    values: data.buckets.map((bucket) => bucket.newReaders),
                    color: "#009fff",
                    unitLabel: "độc giả mới",
                  },
                ]}
                ariaLabel="Biểu đồ số độc giả đăng ký mới theo thời gian"
              />
            </div>
          ) : (
            <ChartSkeleton />
          )}
        </StatsSection>
      </div>
    </>
  );
}
