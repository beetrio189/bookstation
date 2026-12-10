import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { LineChart } from "@/components/stats/line-chart";
import { RangeSelect, useStatsRange } from "@/components/stats/range-select";
import {
  ChartSkeleton,
  formatScore,
  RatingBars,
  StatCard,
  StatsSection,
} from "@/components/stats/stats-parts";
import { useRangeData } from "@/components/stats/use-range-data";
import { formatNumber } from "@/lib/plans";
import {
  fetchPublisherOverview,
  fetchPublisherTimeline,
  fetchTopBooks,
  type PublisherStatsOverview,
} from "@/lib/stats";
import { cn } from "@/lib/utils";

/**
 * Figma "NXB / Thống kê (chủ NXB)": ô số + phân bố sao, lượt xem trang NXB, top 10
 * sách nhiều lượt xem. Mỗi biểu đồ/bảng có ô chọn khoảng riêng.
 */
export function PublisherStatsPage() {
  const [overview, setOverview] = useState<PublisherStatsOverview>();

  useEffect(() => {
    fetchPublisherOverview()
      .then(setOverview)
      .catch(() => undefined);
  }, []);

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Thống kê
      </h1>

      {overview ? (
        <div className="mt-6 flex flex-col gap-8 sm:mt-8">
          <div className="flex flex-col gap-5 xl:flex-row">
            <div className="grid grid-cols-2 gap-3 sm:gap-5 xl:w-150 xl:shrink-0">
              <StatCard
                label="Sách đang hiện"
                value={formatNumber(overview.books.active)}
              />
              <StatCard
                label="Sách đang ẩn"
                value={formatNumber(overview.books.hidden)}
              />
              <StatCard
                label="Lượt đánh giá"
                value={formatNumber(overview.reviews.count)}
              />
              <StatCard
                label="Điểm trung bình"
                value={`★ ${formatScore(overview.reviews.average)}`}
              />
            </div>
            <section className="flex flex-1 flex-col gap-3.5 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-9">
              <h2 className="text-xl font-bold">Phân bố sao</h2>
              <RatingBars distribution={overview.reviews.distribution} />
            </section>
          </div>
          <PageViewsSection min={overview.createdOn} />
          <TopBooksSection min={overview.createdOn} />
        </div>
      ) : (
        <div className="mt-8 flex flex-col gap-8">
          <div className="h-60 animate-pulse rounded-[20px] bg-white/60" />
          <div className="h-100 animate-pulse rounded-[20px] bg-white/60" />
        </div>
      )}
    </>
  );
}

function PageViewsSection({ min }: { min: string }) {
  const range = useStatsRange(min);
  const { data, isStale } = useRangeData(fetchPublisherTimeline, range.range);

  return (
    <StatsSection
      title="Lượt xem trang NXB"
      action={<RangeSelect state={range} />}
    >
      {data ? (
        <div className={cn("transition-opacity", isStale && "opacity-50")}>
          <LineChart
            buckets={data.buckets}
            unit={data.unit}
            series={[
              {
                values: data.buckets.map((bucket) => bucket.views),
                color: "#009fff",
                unitLabel: "lượt xem",
              },
            ]}
            ariaLabel="Biểu đồ lượt xem trang nhà xuất bản theo thời gian"
          />
        </div>
      ) : (
        <ChartSkeleton />
      )}
    </StatsSection>
  );
}

// Figma "Hàng top sách": thanh dài theo sách nhiều lượt nhất, bấm mở thống kê sách
function TopBooksSection({ min }: { min: string }) {
  const range = useStatsRange(min, "7d");
  const { data, isStale } = useRangeData(fetchTopBooks, range.range);
  const max = Math.max(0, ...(data?.books.map((book) => book.views) ?? []));

  return (
    <StatsSection
      title="Top 10 sách nhiều lượt xem"
      action={<RangeSelect state={range} />}
      className="gap-4"
    >
      {!data ? (
        <ChartSkeleton />
      ) : data.books.length === 0 ? (
        <p className="py-6 text-center text-[17px] font-medium text-foreground/60">
          Chưa có lượt xem nào trong khoảng này.
        </p>
      ) : (
        <ol
          className={cn(
            "flex flex-col gap-1 transition-opacity",
            isStale && "opacity-50",
          )}
        >
          {data.books.map((book, index) => (
            <li key={book.id}>
              <Link
                to="/publisher/stats/books/$bookId"
                params={{ bookId: book.id }}
                className="flex items-center gap-3 rounded-xl px-2 py-3 hover:bg-foreground/5 sm:gap-4 sm:px-4"
              >
                <span className="w-6 shrink-0 text-[17px] font-bold text-foreground/50">
                  {index + 1}
                </span>
                <span className="w-32 shrink-0 truncate text-[17px] font-semibold sm:w-80">
                  {book.title}
                </span>
                <span className="h-3.5 flex-1">
                  <span
                    className="block h-full rounded-full bg-[#009fff]"
                    style={{
                      width: `${max > 0 ? Math.max(1, (book.views / max) * 100) : 0}%`,
                    }}
                  />
                </span>
                <span className="w-16 shrink-0 text-right text-[17px] font-bold">
                  {formatNumber(book.views)}
                </span>
                <ChevronRight className="size-5 shrink-0 text-foreground/50" />
              </Link>
            </li>
          ))}
        </ol>
      )}
    </StatsSection>
  );
}
