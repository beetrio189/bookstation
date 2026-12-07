import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BookCover, RatingLine } from "@/components/reader/book-card";
import { ReportButton } from "@/components/reader/report-button";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import {
  BOOK_ERROR_CODES,
  type ContributorRole,
  toDisplayDate,
} from "@/lib/books";
import { type BookDetail, fetchBookDetail } from "@/lib/reader";
import { getRole } from "@/lib/session";
import {
  type BookViewer,
  ReviewSection,
  StarPicker,
  useMyReview,
} from "./-book-reviews";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_reader/books/$slug")({
  // review: id đánh giá cần ghim lên đầu (link từ khu quản trị); sai dạng thì bỏ
  validateSearch: (search: Record<string, unknown>): { review?: string } => ({
    review:
      typeof search.review === "string" && UUID_PATTERN.test(search.review)
        ? search.review
        : undefined,
  }),
  component: BookDetailPage,
});

// Thứ tự hiện người đóng góp và nhãn vai trò (tác giả không ghi vai trò)
const ROLE_ORDER: ContributorRole[] = [
  "author",
  "translator",
  "editor",
  "illustrator",
];
const ROLE_LABEL: Record<ContributorRole, string> = {
  author: "",
  translator: "Dịch giả",
  editor: "Biên tập",
  illustrator: "Minh họa",
};

const DESCRIPTION_PREVIEW_LENGTH = 300;

/**
 * Chi tiết sách (Figma "Chi tiết sách", kiểu Goodreads): cột trái bìa + chấm điểm (trôi
 * theo khi cuộn trên desktop), cột phải thông tin, mô tả, thể loại, đánh giá.
 */
function BookDetailPage() {
  const { slug } = Route.useParams();
  // Mỗi lần tải (đổi sách hoặc bấm Thử lại) có một key; kết quả khác key = đang tải
  const [attempt, setAttempt] = useState(0);
  const key = `${slug}#${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    book?: BookDetail;
    error?: "notFound" | "hidden" | "error";
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;

    fetchBookDetail(slug)
      .then((book) => {
        if (isCurrent) setResult({ key, book });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setResult({
            key,
            error:
              error instanceof ApiError &&
              error.code === BOOK_ERROR_CODES.BOOK_HIDDEN
                ? "hidden"
                : error instanceof ApiError && error.status === 404
                  ? "notFound"
                  : "error",
          });
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [slug, key]);

  useEffect(() => {
    if (result?.book) {
      document.title = `${result.book.title} – BookStation`;
    }
  }, [result]);

  if (result?.key !== key) {
    return <BookDetailSkeleton />;
  }

  if (!result.book) {
    return result.error === "error" ? (
      <PageMessage
        text="Không tải được thông tin sách."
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
    ) : (
      <PageMessage
        text={
          result.error === "hidden"
            ? "NXB sách này đã bị đình chỉ, hoặc sách đang bị ẩn."
            : "Không tìm thấy sách này. Có thể sách đã bị xóa hoặc đổi tên."
        }
        action={
          <Button
            asChild
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            <Link to="/">Về trang chủ</Link>
          </Button>
        }
      />
    );
  }

  // key = slug: sang sách khác thì đánh giá, bản nháp và điểm tải lại từ đầu
  return <BookDetailView key={slug} book={result.book} />;
}

function BookDetailView({ book }: { book: BookDetail }) {
  // Điểm sách: viết/sửa/xóa đánh giá xong thì lấy điểm mới BE trả về
  const [rating, setRating] = useState({
    ratingAvg: book.ratingAvg,
    ratingCount: book.ratingCount,
    ratingScore: book.ratingScore,
  });
  const reviewBoxRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { review: pinnedReviewId } = Route.useSearch();
  // Quản trị viên, KDV, NXB, BTV vào khu độc giả chỉ để xem: không chấm điểm, không viết
  const role = getRole();
  const viewer: BookViewer =
    role === null ? "guest" : role === "reader" ? "reader" : "staff";
  const isGuest = viewer === "guest";
  const my = useMyReview(book.id, viewer === "reader", setRating);

  // Sao dưới bìa: khách thì đi đăng nhập; độc giả thì gửi luôn (hoặc chọn sao trong ô
  // đang soạn dở rồi cuộn tới ô)
  const rateFromCover = (value: number) => {
    if (isGuest) {
      void navigate({ to: "/login" });
      return;
    }
    if (my.rateFromCover(value)) {
      reviewBoxRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1432px] flex-col gap-4 px-4 pt-3 md:gap-6 md:pt-8">
      <nav className="flex min-w-0 items-center gap-1 text-sm font-medium text-foreground/60 md:text-lg">
        <Link
          to="/"
          className="shrink-0 font-semibold text-primary hover:underline"
        >
          Trang chủ
        </Link>
        <ChevronRight className="size-4 shrink-0" />
        <span className="truncate">{book.title}</span>
      </nav>

      <div className="flex flex-col gap-6 md:flex-row md:items-start md:gap-15">
        {/* Cột trái: trôi theo khi cuộn (desktop), dưới header */}
        <aside className="flex flex-col items-center gap-3.5 md:sticky md:top-30 md:w-75 md:shrink-0 md:gap-7">
          <BookCover book={book} className="w-50 md:w-75" />
          {viewer !== "staff" && (
            <div className="flex flex-col items-center gap-1 md:gap-2">
              <StarPicker
                value={my.coverRating}
                onChange={rateFromCover}
                disabled={my.isSaving}
                className="size-8 md:size-9.5"
              />
              <p className="text-[15px] font-medium text-foreground/80 md:text-lg">
                Chấm điểm sách này
              </p>
            </div>
          )}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
          <div className="flex items-start justify-between gap-4">
            <h1 className="min-w-0 text-[26px] leading-tight font-bold wrap-anywhere md:text-5xl">
              {book.title}
            </h1>
            <ReportButton
              targetType="books"
              targetId={book.id}
              targetName={book.title}
              className="mt-0.5 md:mt-2"
            />
          </div>
          <ContributorLine book={book} />
          <RatingLine
            ratingAvg={rating.ratingAvg}
            ratingCount={rating.ratingCount}
            ratingScore={rating.ratingScore}
            className="text-2xl font-bold md:text-[32px]"
            countClassName="text-base font-medium text-foreground/60 md:text-xl"
          />

          {book.description && <Description text={book.description} />}

          {book.genres.length > 0 && (
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1.5 pt-1.5 text-[15px] md:gap-x-4.5 md:pt-2.5 md:text-[17px]">
              <span className="font-medium text-foreground/55">Thể loại</span>
              {/* Chưa có trang thể loại: tạm chỉ là chữ gạch chân */}
              {book.genres.map((genre) => (
                <span
                  key={genre.slug}
                  className="min-w-0 font-bold wrap-anywhere underline"
                >
                  {genre.name}
                </span>
              ))}
            </p>
          )}

          <div className="flex flex-col gap-1.5 pt-1 text-sm font-medium wrap-anywhere text-foreground/65 md:gap-2 md:pt-2.5 md:text-[17px]">
            <p>
              Xuất bản bởi{" "}
              <Link
                to="/publishers/$slug"
                params={{ slug: book.publisher.slug }}
                className="font-bold text-primary hover:underline"
              >
                {book.publisher.name}
              </Link>
            </p>
            <p>
              Ngày quyết định xuất bản{" "}
              {toDisplayDate(book.publishingDecisionDate)}
            </p>
          </div>

          <ReviewSection
            ref={reviewBoxRef}
            bookId={book.id}
            bookTitle={book.title}
            viewer={viewer}
            my={my}
            pinnedReviewId={pinnedReviewId}
            onPinnedDeleted={() => {
              // Bỏ ?review= (tải lại trang không báo "không còn") và lấy điểm sách mới
              void navigate({
                to: "/books/$slug",
                params: { slug: book.slug },
                replace: true,
              });
              fetchBookDetail(book.slug)
                .then((fresh) =>
                  setRating({
                    ratingAvg: fresh.ratingAvg,
                    ratingCount: fresh.ratingCount,
                    ratingScore: fresh.ratingScore,
                  }),
                )
                .catch(() => undefined);
            }}
          />
        </div>
      </div>
    </div>
  );
}

// "Haruki Murakami, Trịnh Lữ (Dịch giả)": tác giả → dịch giả → biên tập → minh họa
function ContributorLine({ book }: { book: BookDetail }) {
  const sorted = ROLE_ORDER.flatMap((role) =>
    book.contributors.filter((contributor) => contributor.role === role),
  );

  return (
    <p className="text-base font-medium wrap-anywhere text-foreground/85 md:text-[22px]">
      {sorted.map((contributor, index) => (
        <span key={`${contributor.role}-${index}`}>
          {index > 0 && ", "}
          {contributor.name}
          {contributor.role !== "author" && (
            <span className="text-foreground/45">
              {" "}
              ({ROLE_LABEL[contributor.role]})
            </span>
          )}
        </span>
      ))}
    </p>
  );
}

// Mô tả dài hơn 300 ký tự thì chỉ hiện 300 ký tự đầu + "…" và nút "Xem thêm"
function Description({ text }: { text: string }) {
  const [isExpanded, setIsExpanded] = useState(false);
  // Array.from: đếm theo ký tự, không cắt đôi emoji / ký tự ghép
  const chars = Array.from(text);
  const isLong = chars.length > DESCRIPTION_PREVIEW_LENGTH;
  const shown =
    isLong && !isExpanded
      ? `${chars.slice(0, DESCRIPTION_PREVIEW_LENGTH).join("").trimEnd()}…`
      : text;

  return (
    <div className="flex flex-col items-start gap-1.5 pt-1 md:pt-1.5">
      <p className="w-full text-[15px]/[1.5] font-normal wrap-anywhere whitespace-pre-line text-foreground/80 md:text-lg/[1.5]">
        {shown}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setIsExpanded((value) => !value)}
          className="text-[15px] font-bold text-primary hover:underline md:text-lg"
        >
          {isExpanded ? "Rút gọn" : "Xem thêm"}
        </button>
      )}
    </div>
  );
}

function PageMessage({
  text,
  action,
}: {
  text: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-4 px-4 py-20 text-center">
      <p className="text-base font-medium text-foreground/60 md:text-lg">
        {text}
      </p>
      {action}
    </div>
  );
}

// Khung xám giữ chỗ lúc tải
function BookDetailSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1432px] animate-pulse flex-col gap-6 px-4 pt-3 md:flex-row md:gap-15 md:pt-20">
      <div className="mx-auto aspect-[2/3] w-50 rounded-[10px] bg-foreground/8 md:mx-0 md:w-75" />
      <div className="flex flex-1 flex-col gap-4">
        <div className="h-9 w-2/3 rounded bg-foreground/8 md:h-12" />
        <div className="h-5 w-1/3 rounded bg-foreground/8" />
        <div className="h-7 w-1/4 rounded bg-foreground/8" />
        <div className="h-24 w-full rounded bg-foreground/8" />
      </div>
    </div>
  );
}
