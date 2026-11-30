import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Star } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { BookCover, RatingLine } from "@/components/reader/book-card";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { type ContributorRole, toDisplayDate } from "@/lib/books";
import { type BookDetail, fetchBookDetail } from "@/lib/reader";
import { getRole } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_reader/books/$slug")({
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

const STARS = [1, 2, 3, 4, 5];
const DESCRIPTION_PREVIEW_LENGTH = 300;

/**
 * Chi tiết sách (Figma "Chi tiết sách", kiểu Goodreads): cột trái bìa + chấm điểm (trôi
 * theo khi cuộn trên desktop), cột phải thông tin, mô tả, thể loại, đánh giá.
 * Chưa có API đánh giá: chọn sao / gửi đánh giá chưa lưu được.
 */
function BookDetailPage() {
  const { slug } = Route.useParams();
  // Mỗi lần tải (đổi sách hoặc bấm Thử lại) có một key; kết quả khác key = đang tải
  const [attempt, setAttempt] = useState(0);
  const key = `${slug}#${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    book?: BookDetail;
    error?: "notFound" | "error";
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

  useEffect(() => {
    if (result?.book) {
      document.title = `${result.book.title} – BookStation`;
    }
  }, [result]);

  if (result?.key !== key) {
    return <BookDetailSkeleton />;
  }

  if (result.error === "notFound" || !result.book) {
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
        text="Không tìm thấy sách này. Có thể sách đã bị xóa hoặc đổi tên."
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

  // key = slug: sang sách khác thì số sao đang chọn về 0
  return <BookDetailView key={slug} book={result.book} />;
}

function BookDetailView({ book }: { book: BookDetail }) {
  // Số sao đang chọn, dùng chung cho hàng sao dưới bìa và ô "Đánh giá của bạn"
  const [rating, setRating] = useState(0);
  const reviewBoxRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const isGuest = getRole() === null;

  // Sao dưới bìa: khách thì đi đăng nhập; độc giả thì chọn sẵn và cuộn tới ô đánh giá
  const rateFromCover = (value: number) => {
    if (isGuest) {
      void navigate({ to: "/login" });
      return;
    }
    setRating(value);
    reviewBoxRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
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
          <div className="flex flex-col items-center gap-1 md:gap-2">
            <StarPicker
              value={rating}
              onChange={rateFromCover}
              className="size-8 md:size-9.5"
            />
            <p className="text-[15px] font-medium text-foreground/80 md:text-lg">
              Chấm điểm sách này
            </p>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
          <h1 className="text-[26px] leading-tight font-bold wrap-anywhere md:text-5xl">
            {book.title}
          </h1>
          <ContributorLine book={book} />
          <RatingLine
            ratingAvg={book.ratingAvg}
            ratingCount={book.ratingCount}
            ratingScore={book.ratingScore}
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
              {/* Chưa có trang NXB cho độc giả: tạm chỉ tô màu link */}
              <span className="font-bold text-primary">
                {book.publisher.name}
              </span>
            </p>
            <p>
              Ngày quyết định xuất bản{" "}
              {toDisplayDate(book.publishingDecisionDate)}
            </p>
          </div>

          <ReviewSection
            ref={reviewBoxRef}
            ratingCount={book.ratingCount}
            isGuest={isGuest}
            rating={rating}
            onRatingChange={setRating}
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

// Hàng 5 sao chọn điểm; rê chuột thì sáng tới sao đang trỏ
function StarPicker({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  className?: string;
}) {
  const [hovered, setHovered] = useState(0);
  const shown = hovered || value;

  return (
    <div className="flex gap-1.5 md:gap-2" onPointerLeave={() => setHovered(0)}>
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`${star} sao`}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovered(star);
          }}
          onClick={() => onChange(star)}
          className="rounded outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
        >
          <Star
            className={cn(
              "text-[#faa819]",
              star <= shown && "fill-[#faa819]",
              className,
            )}
            strokeWidth={1.5}
          />
        </button>
      ))}
    </div>
  );
}

/**
 * Thẻ "Đánh giá (n)": ô "Đánh giá của bạn" (khách thì mời đăng nhập) và danh sách.
 * Khu độc giả chỉ có khách và độc giả (role khác bị đưa về khu của mình).
 */
function ReviewSection({
  ref,
  ratingCount,
  isGuest,
  rating,
  onRatingChange,
}: {
  ref: React.Ref<HTMLDivElement>;
  ratingCount: number;
  isGuest: boolean;
  rating: number;
  onRatingChange: (value: number) => void;
}) {
  const [comment, setComment] = useState("");

  const submit = (event: React.FormEvent) => {
    event.preventDefault();

    if (rating === 0) {
      toast.error("Vui lòng chọn số sao");
      return;
    }

    // TODO: gọi API đánh giá khi BE có
    toast.info("Chức năng đánh giá đang được hoàn thiện");
  };

  return (
    <section className="mt-3 flex flex-col gap-2 rounded-2xl bg-white p-4 md:mt-5 md:rounded-[20px] md:p-8">
      <h2 className="text-lg font-bold md:text-2xl">
        Đánh giá ({ratingCount.toLocaleString("vi-VN")})
      </h2>

      <div
        ref={ref}
        className="rounded-xl bg-cream/50 p-3.5 md:rounded-2xl md:p-5"
      >
        {isGuest ? (
          <div className="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between">
            <p className="text-[15px] font-semibold md:text-lg">
              Đăng nhập để viết đánh giá
            </p>
            <Button
              asChild
              className="h-10 rounded-[10px] px-5 text-base font-bold"
            >
              <Link to="/login">Đăng nhập</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-2.5 md:gap-3">
            <p className="text-[15px] font-semibold md:text-lg">
              Đánh giá của bạn
            </p>
            <StarPicker
              value={rating}
              onChange={onRatingChange}
              className="size-7"
            />
            <textarea
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Viết cảm nhận của bạn (không bắt buộc)…"
              rows={4}
              className="w-full resize-y rounded-[10px] border border-foreground/15 bg-white px-3 py-3 text-sm font-medium outline-none placeholder:text-foreground/45 focus-visible:border-primary md:px-4 md:py-3.5 md:text-base"
            />
            <div className="flex justify-end">
              <Button
                type="submit"
                className="h-11 w-full rounded-[10px] px-6 text-base font-bold md:w-auto md:text-lg"
              >
                Gửi đánh giá
              </Button>
            </div>
          </form>
        )}
      </div>

      {ratingCount === 0 && (
        <p className="py-6 text-center text-[15px] font-medium text-foreground/60 md:text-base">
          Chưa có đánh giá nào. Hãy là người đầu tiên!
        </p>
      )}
    </section>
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
