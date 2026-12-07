import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { BookCard } from "@/components/reader/book-card";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { ScrollRow } from "@/components/reader/scroll-row";
import { SurveyCard } from "@/components/reader/survey-card";
import {
  fetchFeaturedPublisher,
  fetchNewestBooks,
  fetchOpenSurveys,
  fetchTopRatedBooks,
  type BookSummary,
  type FeaturedPublisher,
  type SurveySummary,
} from "@/lib/reader";
import { fetchPublishers, type PublisherCard } from "@/lib/publisher-page";
import { MOCK_GENRES } from "@/lib/reader-mock";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_reader/")({ component: Home });

// Số sách mỗi hàng ở trang chủ
const HOME_ROW_SIZE = 6;

// Lề trái/phải chung với header
const GUTTER = "px-4 md:px-10 2xl:px-25";

// Hàng vuốt ngang trên mọi màn, ẩn thanh cuộn; lề nằm trong hàng để thẻ trượt sát mép màn
const SCROLL_ROW = cn(
  "flex snap-x scroll-px-4 overflow-x-auto [scrollbar-width:none] md:scroll-px-10 2xl:scroll-px-25",
  GUTTER,
);

function Section({
  title,
  seeAllTo,
  children,
}: {
  title: string;
  // Trang "Xem tất cả"; chưa có trang thì để chữ, không bấm được
  seeAllTo?: "/books/newest" | "/books/top-rated" | "/surveys" | "/publishers";
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3.5 md:gap-7.5">
      <div className={cn("flex items-center justify-between gap-4", GUTTER)}>
        <h2 className="text-xl font-bold uppercase md:text-[28px]">{title}</h2>
        {seeAllTo ? (
          <Link
            to={seeAllTo}
            className="flex shrink-0 items-center text-sm font-semibold text-primary hover:underline md:text-lg"
          >
            Xem tất cả
            <ChevronRight className="size-4 md:size-5" />
          </Link>
        ) : (
          <span className="flex shrink-0 items-center text-sm font-semibold text-primary md:text-lg">
            Xem tất cả
            <ChevronRight className="size-4 md:size-5" />
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function BookRow({ books }: { books: BookSummary[] }) {
  return (
    // Chừa chỗ dưới cho bóng của bìa sách khỏi bị cắt.
    // Nút cuộn nằm giữa ảnh bìa: bìa cao 264px (md) / 300px (xl)
    <ScrollRow
      className={cn(SCROLL_ROW, "gap-3.5 pb-3 md:gap-6 xl:gap-8")}
      arrowClassName="md:top-[132px] xl:top-[150px]"
    >
      {books.slice(0, HOME_ROW_SIZE).map((book) => (
        <BookCard key={book.id} book={book} />
      ))}
    </ScrollRow>
  );
}

/**
 * Figma "Sách mới từ NXB (View all)" / mobile "Sách mới từ NXB": tiêu đề có logo + tên NXB.
 * Desktop "(Xem NXB)" đứng ngay sau tên; mobile "Xem NXB ›" màu xanh ở bên phải.
 */
function FeaturedPublisherSection({
  featured,
}: {
  featured: FeaturedPublisher;
}) {
  return (
    <section className="flex flex-col gap-3.5 md:gap-7.5">
      <div
        className={cn(
          "flex items-center justify-between gap-4 md:justify-start md:gap-3",
          GUTTER,
        )}
      >
        <h2 className="flex min-w-0 items-center gap-1.5 text-xl font-bold uppercase md:gap-3 md:text-[28px]">
          <span className="shrink-0">Sách mới từ</span>
          <PublisherLogo
            publisher={featured.publisher}
            className="w-6 border border-white md:w-10"
          />
          <span className="truncate">{featured.publisher.publisherName}</span>
        </h2>
        <Link
          to="/publishers/$slug"
          params={{ slug: featured.publisher.slug }}
          className="flex shrink-0 items-center text-sm font-semibold text-primary hover:underline md:text-lg md:font-medium md:text-foreground"
        >
          <span className="md:hidden">Xem NXB</span>
          <ChevronRight className="size-4 md:hidden" />
          <span className="hidden md:inline">(Xem NXB)</span>
        </Link>
      </div>
      <BookRow books={featured.books} />
    </section>
  );
}

// Trang chủ độc giả (Figma "Trang chủ (mới)"). Các hàng lấy từ API; riêng thể loại còn là mock trong reader-mock.ts
function Home() {
  // null = đang tải; [] = chưa có sách hoặc lỗi → ẩn hàng
  const [newest, setNewest] = useState<BookSummary[] | null>(null);
  const [topRated, setTopRated] = useState<BookSummary[] | null>(null);
  // null = đang tải, chưa có NXB nào đủ điều kiện hoặc lỗi → ẩn hàng
  const [featured, setFeatured] = useState<FeaturedPublisher | null>(null);
  // null = đang tải; [] = không có khảo sát nào đang mở hoặc lỗi → ẩn mục
  const [surveys, setSurveys] = useState<SurveySummary[] | null>(null);
  // null = đang tải; [] = chưa có NXB nào hoặc lỗi → ẩn mục
  const [publishers, setPublishers] = useState<PublisherCard[] | null>(null);

  useEffect(() => {
    fetchNewestBooks()
      // API trả 10 (trang đầu của "Xem tất cả", dùng chung cache); BookRow chỉ hiện 6
      .then(({ books }) => setNewest(books))
      .catch(() => setNewest([]));
    // Như "Sách mới": dùng chung trang đầu với "Xem tất cả", BookRow chỉ hiện 6
    fetchTopRatedBooks()
      .then(({ books }) => setTopRated(books))
      .catch(() => setTopRated([]));
    fetchFeaturedPublisher()
      .then(setFeatured)
      .catch(() => setFeatured(null));
    fetchOpenSurveys()
      .then(({ surveys }) => setSurveys(surveys))
      .catch(() => setSurveys([]));
    // Trang đầu của "Tất cả nhà xuất bản" (20 NXB nhiều lượt đánh giá nhất)
    fetchPublishers()
      .then(({ publishers }) => setPublishers(publishers))
      .catch(() => setPublishers([]));
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-480 flex-col gap-7 pt-1 md:gap-12 md:pt-2">
      {/* Bấm thể loại chưa lọc được: trang thể loại chưa có */}
      <div className={cn(SCROLL_ROW, "items-center gap-2 md:gap-3")}>
        <span className="mr-1 hidden shrink-0 text-lg font-bold md:inline">
          Thể loại:
        </span>
        {MOCK_GENRES.map((genre) => (
          <span
            key={genre.id}
            className="shrink-0 rounded-full border border-[#dcd9d1] bg-white px-3.5 py-1.5 text-sm font-semibold md:px-4.5 md:py-2 md:text-base"
          >
            {genre.name}
          </span>
        ))}
      </div>

      {featured && <FeaturedPublisherSection featured={featured} />}

      {topRated !== null && topRated.length > 0 && (
        <Section title="Đánh giá cao nhất" seeAllTo="/books/top-rated">
          <BookRow books={topRated} />
        </Section>
      )}

      {newest !== null && newest.length > 0 && (
        <Section title="Sách mới" seeAllTo="/books/newest">
          <BookRow books={newest} />
        </Section>
      )}

      {surveys !== null && surveys.length > 0 && (
        <Section title="Khảo sát đang mở" seeAllTo="/surveys">
          <div
            className={cn(
              "grid gap-3.5 md:grid-cols-2 md:gap-6 xl:grid-cols-3 xl:gap-10",
              GUTTER,
            )}
          >
            {/* API trả 10 (trang đầu của "Xem tất cả", dùng chung cache); trang chủ hiện 3 */}
            {surveys.slice(0, 3).map((survey) => (
              <SurveyCard key={survey.id} survey={survey} />
            ))}
          </div>
        </Section>
      )}

      {publishers !== null && publishers.length > 0 && (
        <Section title="Nhà xuất bản" seeAllTo="/publishers">
          <ScrollRow
            className={cn(SCROLL_ROW, "gap-5 pb-1 md:gap-15")}
            arrowClassName="md:top-[60px]"
          >
            {publishers.map((publisher) => (
              <Link
                key={publisher.id}
                to="/publishers/$slug"
                params={{ slug: publisher.slug }}
                className="group flex w-18 shrink-0 snap-start flex-col items-center gap-2 md:w-30 md:gap-3.5"
              >
                <PublisherLogo
                  publisher={publisher}
                  className="w-full border-4 border-white"
                />
                <span className="w-full truncate text-center text-xs font-bold group-hover:underline md:text-lg">
                  {publisher.publisherName}
                </span>
              </Link>
            ))}
          </ScrollRow>
        </Section>
      )}
    </div>
  );
}
