import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BookCard } from "@/components/reader/book-card";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { ReportButton } from "@/components/reader/report-button";
import { SurveyRow } from "@/components/reader/survey-card";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { formatNumber } from "@/lib/plans";
import {
  bannerUrl,
  fetchPublicPublisher,
  fetchPublisherBooks,
  PUBLISHER_BOOKS_SORTS,
  type PublicPublisher,
  type PublisherBooksPosition,
  type PublisherBooksSort,
} from "@/lib/publisher-page";
import {
  fetchOpenSurveys,
  type BookListItem,
  type OpenSurveysPosition,
  type SurveySummary,
} from "@/lib/reader";
import { cn } from "@/lib/utils";

const SORT_VALUES = PUBLISHER_BOOKS_SORTS.map((item) => item.value);
// Banner tự chuyển sau mỗi 5 giây, dừng khi rê chuột lên
const BANNER_INTERVAL_MS = 5000;

export const Route = createFileRoute("/_reader/publishers/$slug")({
  // Tab và cách sắp nằm trên URL: gửi link hay bấm quay lại vẫn giữ nguyên
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: "surveys"; sort?: Exclude<PublisherBooksSort, "newest"> } => ({
    tab: search.tab === "surveys" ? "surveys" : undefined,
    sort:
      search.sort !== "newest" &&
      SORT_VALUES.includes(search.sort as PublisherBooksSort)
        ? (search.sort as Exclude<PublisherBooksSort, "newest">)
        : undefined,
  }),
  component: PublisherPage,
});

function PageMessage({ text, action }: { text: string; action: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-[1032px] flex-col items-center gap-4 px-4 py-16 text-center">
      <p className="text-base font-medium text-foreground/60 md:text-lg">
        {text}
      </p>
      {action}
    </div>
  );
}

/**
 * Trang công khai của NXB (Figma "Trang NXB công khai / Tab Sách", "Tab Khảo sát" và
 * bản mobile). Cả trang tô màu themeColor (thẻ vẫn trắng). NXB bị đình chỉ → 404.
 */
function PublisherPage() {
  const { slug } = Route.useParams();
  const [attempt, setAttempt] = useState(0);
  const key = `${slug}#${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    publisher?: PublicPublisher;
    error?: "notFound" | "error";
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;

    fetchPublicPublisher(slug)
      .then((publisher) => {
        if (isCurrent) setResult({ key, publisher });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setResult({
            key,
            error:
              error instanceof ApiError && error.status === 404
                ? "notFound"
                : "error",
          });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [slug, key]);

  const themeColor = result?.publisher?.themeColor;

  // Màu nền phủ cả trang (header, footer nằm trong layout): đặt biến CSS cho layout
  useEffect(() => {
    if (!themeColor) {
      return;
    }

    document.documentElement.style.setProperty("--reader-bg", themeColor);

    return () => {
      document.documentElement.style.removeProperty("--reader-bg");
    };
  }, [themeColor]);

  useEffect(() => {
    if (result?.publisher) {
      document.title = `${result.publisher.name} – BookStation`;
    }
  }, [result]);

  if (result?.key !== key) {
    return <PublisherSkeleton />;
  }

  if (!result.publisher) {
    return result.error === "notFound" ? (
      <PageMessage
        text="Không tìm thấy nhà xuất bản này. Có thể nhà xuất bản đã đổi tên hoặc đang tạm ẩn."
        action={
          <Button
            asChild
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            <Link to="/publishers">Xem các nhà xuất bản</Link>
          </Button>
        }
      />
    ) : (
      <PageMessage
        text="Không tải được trang nhà xuất bản."
        action={
          <Button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        }
      />
    );
  }

  return <PublisherView key={slug} publisher={result.publisher} />;
}

function PublisherSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-480 animate-pulse flex-col gap-6 px-4 pt-2 md:gap-9 md:px-10 2xl:px-25">
      <div className="aspect-[1920/700] w-full rounded-xl bg-foreground/8 md:rounded-[20px]" />
      <div className="flex items-center gap-4 md:gap-7">
        <div className="size-18 shrink-0 rounded-xl bg-foreground/8 md:size-35 md:rounded-[20px]" />
        <div className="flex flex-1 flex-col gap-2">
          <div className="h-7 w-1/3 rounded bg-foreground/8 md:h-10" />
          <div className="h-4 w-1/4 rounded bg-foreground/8" />
        </div>
      </div>
    </div>
  );
}

function PublisherView({ publisher }: { publisher: PublicPublisher }) {
  const { tab, sort } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  return (
    <div className="mx-auto flex w-full max-w-480 flex-col gap-5 px-4 pt-2 md:gap-9 md:px-10 2xl:px-25">
      {publisher.banners.length > 0 && (
        <BannerCarousel banners={publisher.banners} />
      )}

      <PublisherInfo publisher={publisher} />

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-7 md:gap-9" role="tablist">
          <TabLink
            label="Sách"
            isActive={tab !== "surveys"}
            search={{ sort }}
          />
          <TabLink
            label="Khảo sát"
            isActive={tab === "surveys"}
            search={{ tab: "surveys", sort }}
          />
        </div>
        {tab !== "surveys" && (
          <label className="relative flex h-12 items-center rounded-xl border-2 border-foreground bg-white md:h-14 md:w-75">
            <span className="sr-only">Sắp xếp</span>
            <select
              value={sort ?? "newest"}
              onChange={(event) => {
                const value = event.target.value as PublisherBooksSort;

                void navigate({
                  search: (prev) => ({
                    ...prev,
                    sort: value === "newest" ? undefined : value,
                  }),
                  replace: true,
                });
              }}
              className="h-full w-full appearance-none bg-transparent pr-12 pl-4 text-base font-semibold outline-none md:pl-5 md:text-lg"
            >
              {PUBLISHER_BOOKS_SORTS.map((item) => (
                <option key={item.value} value={item.value}>
                  Sắp xếp: {item.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 size-5.5 md:right-5" />
          </label>
        )}
      </div>

      {tab === "surveys" ? (
        <SurveysTab publisherId={publisher.id} />
      ) : (
        // key: đổi cách sắp thì tải lại từ đầu
        <BooksTab
          key={sort ?? "newest"}
          slug={publisher.slug}
          sort={sort ?? "newest"}
        />
      )}
    </div>
  );
}

function TabLink({
  label,
  isActive,
  search,
}: {
  label: string;
  isActive: boolean;
  search: { tab?: "surveys"; sort?: Exclude<PublisherBooksSort, "newest"> };
}) {
  return (
    <Link
      from={Route.fullPath}
      search={search}
      replace
      role="tab"
      aria-selected={isActive}
      className={cn(
        "flex flex-col gap-1.5 text-lg font-bold md:gap-2 md:text-2xl",
        isActive
          ? "text-foreground"
          : "text-foreground/50 hover:text-foreground/75",
      )}
    >
      {label}
      <span
        className={cn("h-0.75 rounded-full md:h-1", isActive && "bg-primary")}
      />
    </Link>
  );
}

// Banner 1920×700 trượt ngang, tự chuyển sau 5 giây; 1 banner thì không có nút và chấm
function BannerCarousel({ banners }: { banners: string[] }) {
  const [index, setIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const count = banners.length;

  useEffect(() => {
    if (count < 2 || isPaused) {
      return;
    }

    const timer = window.setInterval(
      () => setIndex((value) => (value + 1) % count),
      BANNER_INTERVAL_MS,
    );

    return () => window.clearInterval(timer);
  }, [count, isPaused]);

  const go = (step: number) =>
    setIndex((value) => (value + step + count) % count);

  return (
    <section
      aria-label="Banner"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      className="relative aspect-[1920/700] w-full overflow-hidden rounded-xl bg-white md:rounded-[20px]"
    >
      <div
        className="flex h-full transition-transform duration-500 ease-out"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {banners.map((publicId, i) => (
          <img
            key={publicId}
            src={bannerUrl(publicId)}
            alt=""
            aria-hidden={i !== index}
            loading={i === 0 ? "eager" : "lazy"}
            className="size-full shrink-0 object-cover"
          />
        ))}
      </div>
      {count > 1 && (
        <>
          <button
            type="button"
            aria-label="Banner trước"
            onClick={() => go(-1)}
            className="absolute top-1/2 left-3 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 hover:bg-white md:flex"
          >
            <ChevronLeft className="size-6" />
          </button>
          <button
            type="button"
            aria-label="Banner sau"
            onClick={() => go(1)}
            className="absolute top-1/2 right-3 hidden size-12 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 hover:bg-white md:flex"
          >
            <ChevronRight className="size-6" />
          </button>
          <div className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 items-center gap-1.5 md:bottom-5 md:gap-2.5">
            {banners.map((publicId, i) => (
              <button
                key={publicId}
                type="button"
                aria-label={`Banner ${i + 1}`}
                aria-current={i === index}
                onClick={() => setIndex(i)}
                className={cn(
                  "rounded-full bg-white transition-all",
                  i === index
                    ? "size-2 md:size-3"
                    : "size-1.5 opacity-55 md:size-2.5",
                )}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

function PublisherInfo({ publisher }: { publisher: PublicPublisher }) {
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  // Chỉ hiện "Xem thêm" khi giới thiệu dài hơn 3 dòng
  const [isClamped, setIsClamped] = useState(false);
  const logoUrl = imageUrl(publisher.logoPublicId, "logoLarge");

  useEffect(() => {
    const element = descriptionRef.current;

    if (!element) {
      return;
    }

    const measure = () =>
      setIsClamped(element.scrollHeight > element.clientHeight + 1);
    const observer = new ResizeObserver(measure);

    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  return (
    <section className="flex flex-col gap-3 md:flex-row md:gap-7">
      <div className="flex items-center gap-3.5 md:contents">
        <div className="flex size-18 shrink-0 items-center justify-center overflow-hidden rounded-xl md:size-35 md:rounded-[20px]">
          {logoUrl ? (
            <img src={logoUrl} alt="" className="size-full object-contain" />
          ) : (
            <PublisherLogo
              publisher={{ publisherName: publisher.name }}
              className="w-full"
            />
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-1 md:hidden">
          <h1 className="text-[22px] font-bold wrap-anywhere">
            {publisher.name}
          </h1>
          <Counts publisher={publisher} />
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <h1 className="hidden text-[40px]/tight font-bold wrap-anywhere md:block">
          {publisher.name}
        </h1>
        <div className="hidden md:block">
          <Counts publisher={publisher} />
        </div>
        {publisher.description && (
          <div className="flex flex-col items-start gap-1">
            <p
              ref={descriptionRef}
              className={cn(
                "text-sm/[1.5] font-medium wrap-anywhere whitespace-pre-line md:text-[17px]/[1.5]",
                !isExpanded && "line-clamp-3",
              )}
            >
              {publisher.description}
            </p>
            {(isClamped || isExpanded) && (
              <button
                type="button"
                onClick={() => setIsExpanded((value) => !value)}
                className="text-sm font-semibold text-primary hover:underline md:text-base"
              >
                {isExpanded ? "Thu gọn" : "Xem thêm"}
              </button>
            )}
          </div>
        )}
      </div>
      <ReportButton
        targetType="publishers"
        targetId={publisher.id}
        targetName={publisher.name}
        className="self-start"
      />
    </section>
  );
}

function Counts({ publisher }: { publisher: PublicPublisher }) {
  return (
    <p className="text-sm font-semibold text-foreground/60 md:text-lg">
      {formatNumber(publisher.bookCount)} sách ·{" "}
      {formatNumber(publisher.ratingCount)} đánh giá
    </p>
  );
}

function LoadMore({
  isLoading,
  onClick,
}: {
  isLoading: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex justify-center pt-1 md:pt-2">
      <Button
        type="button"
        onClick={onClick}
        disabled={isLoading}
        className="h-12 w-full rounded-[10px] px-10 text-base font-bold md:w-auto md:text-lg"
      >
        {isLoading ? "Đang tải…" : "Xem thêm"}
      </Button>
    </div>
  );
}

function EmptyCard({ text }: { text: string }) {
  return (
    <p className="rounded-2xl bg-white px-4 py-12 text-center text-base font-medium text-foreground/60 md:rounded-[20px] md:text-lg">
      {text}
    </p>
  );
}

function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <p className="text-base font-medium text-foreground/60 md:text-lg">
        Không tải được danh sách.
      </p>
      <Button
        type="button"
        onClick={onRetry}
        className="h-11 rounded-[10px] px-10 text-base font-bold"
      >
        Thử lại
      </Button>
    </div>
  );
}

// Lưới thẻ sách (Figma "Lưới sách"): 2 / 3 / 4 / 6 cột theo bề rộng; 12 cuốn mỗi lần nên hàng nào cũng đầy
function BooksTab({ slug, sort }: { slug: string; sort: PublisherBooksSort }) {
  // null = đang tải lần đầu
  const [books, setBooks] = useState<BookListItem[] | null>(null);
  const [next, setNext] = useState<PublisherBooksPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    fetchPublisherBooks(slug, sort)
      .then((page) => {
        setBooks(page.books);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, [slug, sort]);

  const loadMore = () => {
    setIsLoadingMore(true);
    fetchPublisherBooks(slug, sort, next)
      .then((page) => {
        setBooks((current) => [...(current ?? []), ...page.books]);
        setNext(page.next);
      })
      // Giữ nguyên `next` để bấm lại được
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  if (hasError) {
    return (
      <ErrorCard
        onRetry={() => {
          setHasError(false);
          loadFirstPage();
        }}
      />
    );
  }

  if (books === null) {
    return (
      <div className="grid animate-pulse grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="aspect-[2/3] rounded-[10px] bg-foreground/8"
          />
        ))}
      </div>
    );
  }

  if (books.length === 0) {
    return <EmptyCard text="Nhà xuất bản chưa có sách nào." />;
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 md:gap-x-6 md:gap-y-10 xl:grid-cols-6 xl:gap-x-8">
        {books.map((book) => (
          <BookCard
            key={book.id}
            book={book}
            className="w-auto md:w-auto xl:w-auto"
          />
        ))}
      </div>
      {next && <LoadMore isLoading={isLoadingMore} onClick={loadMore} />}
    </>
  );
}

// Khảo sát đang mở của NXB, sắp hết hạn trước (GET /surveys?publisherId=)
function SurveysTab({ publisherId }: { publisherId: string }) {
  const [surveys, setSurveys] = useState<SurveySummary[] | null>(null);
  const [next, setNext] = useState<OpenSurveysPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    fetchOpenSurveys(undefined, publisherId)
      .then((page) => {
        setSurveys(page.surveys);
        setNext(page.next);
      })
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, [publisherId]);

  const loadMore = () => {
    setIsLoadingMore(true);
    fetchOpenSurveys(next, publisherId)
      .then((page) => {
        setSurveys((current) => [...(current ?? []), ...page.surveys]);
        setNext(page.next);
      })
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  if (hasError) {
    return (
      <ErrorCard
        onRetry={() => {
          setHasError(false);
          loadFirstPage();
        }}
      />
    );
  }

  if (surveys === null) {
    return (
      <div className="h-32 animate-pulse rounded-2xl bg-white/60 md:rounded-[20px]" />
    );
  }

  if (surveys.length === 0) {
    return <EmptyCard text="Chưa có khảo sát nào đang mở." />;
  }

  return (
    <>
      <div className="flex flex-col gap-3 md:gap-4">
        {surveys.map((survey) => (
          <SurveyRow key={survey.id} survey={survey} />
        ))}
      </div>
      {next && <LoadMore isLoading={isLoadingMore} onClick={loadMore} />}
    </>
  );
}
