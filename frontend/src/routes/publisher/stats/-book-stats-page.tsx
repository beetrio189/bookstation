import { Link } from "@tanstack/react-router";
import { Check, ExternalLink } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { LineChart, type LineSeries } from "@/components/stats/line-chart";
import { RangeSelect, useStatsRange } from "@/components/stats/range-select";
import {
  ChartSkeleton,
  formatScore,
  RatingBars,
  StatsSection,
} from "@/components/stats/stats-parts";
import { useRangeData } from "@/components/stats/use-range-data";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { formatNumber } from "@/lib/plans";
import {
  fetchBookStats,
  fetchBookStatsReviews,
  fetchBookTimeline,
  vietnamDate,
  type PublisherBookStats,
  type StatsReviewPage,
} from "@/lib/stats";
import { cn } from "@/lib/utils";
import {
  Comment,
  ReviewDate,
  StarText,
} from "@/routes/_reader/books/-book-reviews";

const VIEWS_COLOR = "#009fff";
const REVIEWS_COLOR = "#f47230";

/**
 * Figma "NXB / Thống kê sách": thông tin + phân bố sao, lượt xem và đánh giá mới theo
 * thời gian (chung một biểu đồ, bật/tắt từng đường), nhận xét. Sách ẩn
 * vẫn xem được; chỉ sách đang hiện mới có link "Xem trang sách".
 */
export function BookStatsPage({ bookId }: { bookId: string }) {
  // null = không có sách này (đã xóa hoặc của NXB khác)
  const [book, setBook] = useState<PublisherBookStats | null>();

  useEffect(() => {
    fetchBookStats(bookId)
      .then(setBook)
      .catch((error) => {
        if (error instanceof ApiError && error.status === 404) setBook(null);
      });
  }, [bookId]);

  return (
    <>
      <h1 className="mt-5 flex min-w-0 flex-wrap items-baseline gap-x-2.5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        <Link
          to="/publisher/stats"
          className="text-foreground/50 hover:text-foreground"
        >
          Thống kê
        </Link>
        <span className="text-foreground/30">/</span>
        {book && <span className="min-w-0 wrap-anywhere">{book.title}</span>}
      </h1>

      {book === null ? (
        <p className="mt-7 text-lg font-medium">Không tìm thấy sách này.</p>
      ) : book === undefined ? (
        <div className="mt-8 h-60 animate-pulse rounded-[20px] bg-white/60" />
      ) : (
        <div className="mt-6 flex flex-col gap-8 sm:mt-8">
          <BookInfo book={book} />
          <TimelineSection book={book} />
          <ReviewsSection bookId={book.id} />
        </div>
      )}
    </>
  );
}

function BookInfo({ book }: { book: PublisherBookStats }) {
  const cover = imageUrl(book.coverPublicId, "coverCard");

  return (
    <section className="flex flex-col gap-8 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-9 lg:flex-row lg:gap-12">
      <div className="flex gap-6">
        {cover ? (
          <img
            src={cover}
            alt=""
            className="h-45 w-30 shrink-0 rounded-lg object-cover"
          />
        ) : (
          <div className="h-45 w-30 shrink-0 rounded-lg bg-[#e2dccb]" />
        )}
        <div className="flex min-w-0 flex-col items-start gap-3">
          <p className="text-[28px]/[1.25] font-bold wrap-anywhere">
            {book.title}
          </p>
          <span
            className={cn(
              "rounded-full px-3 py-1 text-[15px] font-bold",
              book.status === "active"
                ? "bg-[#00b894]/15 text-[#008a6a]"
                : "bg-foreground/8 text-foreground/70",
            )}
          >
            {book.status === "active" ? "Đang hiện" : "Đang ẩn"}
          </span>
          <p className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold text-[#faa819]">
              ★ {formatScore(book.ratingAvg)}
            </span>
            <span className="text-lg font-semibold text-foreground/60">
              ({formatNumber(book.ratingCount)} lượt đánh giá)
            </span>
          </p>
          {book.status === "active" && (
            <Link
              to="/books/$slug"
              params={{ slug: book.slug }}
              target="_blank"
              className="flex items-center gap-1.5 text-[17px] font-bold text-primary hover:underline"
            >
              Xem trang sách
              <ExternalLink className="size-4.5" />
            </Link>
          )}
        </div>
      </div>
      <div className="flex flex-1 flex-col gap-3.5">
        <h2 className="text-xl font-bold">Phân bố sao</h2>
        <RatingBars distribution={book.distribution} />
      </div>
    </section>
  );
}

// Nút bật/tắt một biểu đồ: ô vuông màu của đường + tên
function SeriesToggle({
  label,
  color,
  isOn,
  onToggle,
}: {
  label: string;
  color: string;
  isOn: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={isOn}
      onClick={onToggle}
      className="flex items-center gap-2 rounded-full border border-foreground/15 bg-white px-3.5 py-2 text-base font-semibold hover:bg-foreground/5"
    >
      <span
        className="flex size-4.5 items-center justify-center rounded-[5px] border-2"
        style={{
          borderColor: color,
          backgroundColor: isOn ? color : undefined,
        }}
      >
        {isOn && <Check className="size-3.5 text-white" strokeWidth={3.5} />}
      </span>
      {label}
    </button>
  );
}

function TimelineSection({ book }: { book: PublisherBookStats }) {
  const range = useStatsRange(vietnamDate(book.createdAt));
  const { data, isStale } = useRangeData(
    (value) => fetchBookTimeline(book.id, value),
    range.range,
  );
  const [showViews, setShowViews] = useState(true);
  const [showReviews, setShowReviews] = useState(true);
  // Bật cả hai thì chung một biểu đồ: lượt xem trục trái, đánh giá mới trục phải
  const series: LineSeries[] = [];
  if (data && showViews) {
    series.push({
      values: data.buckets.map((bucket) => bucket.views),
      color: VIEWS_COLOR,
      unitLabel: "lượt xem",
    });
  }
  if (data && showReviews) {
    series.push({
      values: data.buckets.map((bucket) => bucket.newReviews),
      color: REVIEWS_COLOR,
      unitLabel: "đánh giá mới",
    });
  }

  return (
    <StatsSection title="Theo thời gian" action={<RangeSelect state={range} />}>
      <div className="flex flex-wrap gap-3">
        <SeriesToggle
          label="Lượt xem"
          color={VIEWS_COLOR}
          isOn={showViews}
          onToggle={() => setShowViews((value) => !value)}
        />
        <SeriesToggle
          label="Đánh giá mới"
          color={REVIEWS_COLOR}
          isOn={showReviews}
          onToggle={() => setShowReviews((value) => !value)}
        />
      </div>
      {!data ? (
        <ChartSkeleton />
      ) : series.length === 0 ? (
        <p className="flex h-70 items-center justify-center text-[17px] font-medium text-foreground/60">
          Chọn ít nhất một đường để xem biểu đồ.
        </p>
      ) : (
        <div className={cn("transition-opacity", isStale && "opacity-50")}>
          <LineChart
            buckets={data.buckets}
            unit={data.unit}
            series={series}
            ariaLabel="Biểu đồ lượt xem và đánh giá mới của sách theo thời gian"
          />
        </div>
      )}
    </StatsSection>
  );
}

/**
 * Nhận xét (đánh giá có lời bình), mới nhất trước, 10 cái mỗi lần + "Xem thêm".
 * Bấm ảnh hoặc tên mở trang cá nhân người viết ở tab mới.
 */
function ReviewsSection({ bookId }: { bookId: string }) {
  const [page, setPage] = useState<StatsReviewPage>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  useEffect(() => {
    fetchBookStatsReviews(bookId)
      .then(setPage)
      .catch(() => undefined);
  }, [bookId]);

  const loadMore = () => {
    if (!page?.next) return;
    setIsLoadingMore(true);

    fetchBookStatsReviews(bookId, page.next.afterId)
      .then((result) =>
        setPage({
          reviews: [...page.reviews, ...result.reviews],
          next: result.next,
        }),
      )
      // Giữ nguyên `next` để bấm lại được; lỗi hệ thống đã có toast
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <StatsSection title="Nhận xét" className="gap-2">
      {!page ? (
        <div className="h-30 animate-pulse rounded-xl bg-foreground/5" />
      ) : page.reviews.length === 0 ? (
        <p className="py-6 text-center text-[17px] font-medium text-foreground/60">
          Chưa có nhận xét nào.
        </p>
      ) : (
        <div className="flex flex-col">
          {page.reviews.map((review) => (
            <article
              key={review.id}
              className="flex gap-3.5 border-b border-foreground/10 py-4.5"
            >
              <Link
                to="/users/$id"
                params={{ id: review.user.id }}
                target="_blank"
                tabIndex={-1}
                className="h-fit shrink-0"
              >
                <Avatar
                  src={imageUrl(review.user.avatarPublicId, "logoSmall")}
                  size={44}
                />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 text-[17px] font-bold wrap-anywhere">
                    <Link
                      to="/users/$id"
                      params={{ id: review.user.id }}
                      target="_blank"
                      className="hover:underline"
                    >
                      {review.user.name}
                    </Link>
                  </p>
                  <ReviewDate review={review} />
                </div>
                <StarText value={review.rating} className="text-base" />
                <Comment text={review.comment} />
              </div>
            </article>
          ))}
          {page.next && (
            <div className="flex justify-center pt-5">
              <Button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="h-12 w-full rounded-[10px] px-10 text-lg font-bold md:w-auto"
              >
                {isLoadingMore ? "Đang tải…" : "Xem thêm"}
              </Button>
            </div>
          )}
        </div>
      )}
    </StatsSection>
  );
}
