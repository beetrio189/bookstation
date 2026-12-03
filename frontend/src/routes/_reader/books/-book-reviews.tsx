import { Link } from "@tanstack/react-router";
import { ChevronDown, Star } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { BOOK_ERROR_CODES } from "@/lib/books";
import {
  type BookRating,
  type BookReview,
  createReview,
  deleteReview,
  fetchBookReviews,
  fetchMyReview,
  type MyReview,
  REVIEW_ALREADY_EXISTS_CODE,
  REVIEW_COMMENT_MAX_LENGTH,
  type ReviewInput,
  type ReviewSort,
  updateReview,
} from "@/lib/reviews";
import { getUserId } from "@/lib/session";
import { cn } from "@/lib/utils";

const STARS = [1, 2, 3, 4, 5];
// Lời bình dài cắt như mô tả sách
const COMMENT_PREVIEW_LENGTH = 300;

// Lỗi hệ thống (429, 5xx, mất mạng) api.ts đã báo toast; lỗi khác báo câu của BE
const toastError = (error: unknown) => {
  if (error instanceof ApiError && !isSystemError(error.status)) {
    toast.error(error.message);
  }
};

// "30/11/2026"; đã sửa thì kèm "· đã chỉnh sửa" (mobile bỏ năm cho gọn, như Figma)
export function ReviewDate({
  review,
  className,
}: {
  review: Pick<MyReview, "createdAt" | "updatedAt">;
  className?: string;
}) {
  const date = new Date(review.createdAt);
  // Tự ghép dd/mm: toLocaleDateString("vi-VN") ra "30-11" ở một số trình duyệt
  const dayMonth = [date.getDate(), date.getMonth() + 1]
    .map((part) => String(part).padStart(2, "0"))
    .join("/");
  const isEdited = review.updatedAt !== review.createdAt;

  return (
    <p
      className={cn(
        "shrink-0 text-[13px] font-medium text-foreground/55 md:text-[15px]",
        className,
      )}
    >
      {dayMonth}
      <span className={cn(isEdited && "hidden md:inline")}>
        /{date.getFullYear()}
      </span>
      {isEdited && " · đã chỉnh sửa"}
    </p>
  );
}

// "★★★★☆" màu vàng
export function StarText({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  return (
    <span
      aria-label={`${value} sao`}
      className={cn("font-bold text-[#faa819]", className)}
    >
      {"★".repeat(value)}
      {"☆".repeat(5 - value)}
    </span>
  );
}

// Lời bình: quá 300 ký tự thì cắt + "… Xem thêm" ngay cuối đoạn, bấm lại "Rút gọn"
export function Comment({
  text,
  className,
}: {
  text: string;
  className?: string;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  // Array.from: đếm theo ký tự, không cắt đôi emoji / ký tự ghép
  const chars = Array.from(text);
  const isLong = chars.length > COMMENT_PREVIEW_LENGTH;
  const shown =
    isLong && !isExpanded
      ? `${chars.slice(0, COMMENT_PREVIEW_LENGTH).join("").trimEnd()}…`
      : text;

  return (
    <p
      className={cn(
        "w-full text-sm/[1.5] font-normal wrap-anywhere whitespace-pre-line text-foreground/80 md:text-base/[1.5]",
        className,
      )}
    >
      {shown}
      {isLong && (
        <>
          {" "}
          <button
            type="button"
            onClick={() => setIsExpanded((value) => !value)}
            className="font-bold text-primary hover:underline"
          >
            {isExpanded ? "Rút gọn" : "Xem thêm"}
          </button>
        </>
      )}
    </p>
  );
}

// Hàng 5 sao chọn điểm; rê chuột thì sáng tới sao đang trỏ
export function StarPicker({
  value,
  onChange,
  disabled,
  className,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  className?: string;
}) {
  const [hovered, setHovered] = useState(0);
  const shown = (!disabled && hovered) || value;

  return (
    <div className="flex gap-1.5 md:gap-2" onPointerLeave={() => setHovered(0)}>
      {STARS.map((star) => (
        <button
          key={star}
          type="button"
          aria-label={`${star} sao`}
          disabled={disabled}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setHovered(star);
          }}
          onClick={() => onChange(star)}
          className="rounded outline-none focus-visible:ring-2 focus-visible:ring-primary/50 disabled:cursor-wait"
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

export type MyReviewState = ReturnType<typeof useMyReview>;

/**
 * Đánh giá của độc giả đang đăng nhập cho sách (GET /me lúc mở trang) và bản nháp trong
 * ô "Đánh giá của bạn". Viết/sửa/xóa xong thì báo điểm mới của sách qua onBookRating.
 * Khách (enabled = false) thì không gọi API.
 */
export function useMyReview(
  bookId: string,
  enabled: boolean,
  onBookRating: (rating: BookRating) => void,
) {
  // Mỗi lần tải /me có một số; kết quả khác số = đang tải
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    attempt: number;
    review: MyReview | null;
    failed?: boolean;
  } | null>(enabled ? null : { attempt: 0, review: null });
  const [isEditing, setIsEditing] = useState(false);
  const [draftRating, setDraftRating] = useState(0);
  const [draftComment, setDraftComment] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  // Số sao vừa bấm dưới bìa, hiện ngay trong lúc chờ PUT
  const [pendingRating, setPendingRating] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let isCurrent = true;

    fetchMyReview(bookId)
      .then((review) => {
        if (isCurrent) setLoaded({ attempt, review });
      })
      .catch(() => {
        if (isCurrent) setLoaded({ attempt, review: null, failed: true });
      });

    return () => {
      isCurrent = false;
    };
  }, [bookId, enabled, attempt]);

  const status: "loading" | "error" | "ready" =
    loaded?.attempt !== attempt ? "loading" : loaded.failed ? "error" : "ready";
  const review = status === "ready" ? (loaded?.review ?? null) : null;

  const setReview = (next: MyReview | null) =>
    setLoaded({ attempt, review: next });

  // Viết (chưa có đánh giá) hoặc sửa; true = đã lưu
  const save = async (input: ReviewInput) => {
    const isCreate = review === null;
    setIsSaving(true);

    try {
      const saved = isCreate
        ? await createReview(bookId, input)
        : await updateReview(bookId, input);
      setReview(saved.review);
      onBookRating(saved.book);
      return true;
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === REVIEW_ALREADY_EXISTS_CODE
      ) {
        // Đã đánh giá ở tab khác: tải lại để hiện đánh giá đó
        toast.error(error.message);
        setAttempt((value) => value + 1);
      } else if (
        error instanceof ApiError &&
        error.status === 404 &&
        error.code !== BOOK_ERROR_CODES.BOOK_HIDDEN
      ) {
        toast.error("Đánh giá của bạn không còn nữa, hãy viết lại");
        setReview(null);
        setIsEditing(false);
      } else {
        toastError(error);
      }
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const submit = async () => {
    if (draftRating === 0) {
      toast.error("Vui lòng chọn số sao");
      return;
    }

    const isSaved = await save({
      rating: draftRating,
      comment: draftComment.trim() || undefined,
    });

    if (isSaved) {
      setIsEditing(false);
      setDraftRating(0);
      setDraftComment("");
    }
  };

  const remove = async () => {
    setIsSaving(true);

    try {
      const { book } = await deleteReview(bookId);
      onBookRating(book);
      setReview(null);
      return true;
    } catch (error) {
      // Đã xóa ở tab khác: coi như xóa xong
      if (error instanceof ApiError && error.status === 404) {
        setReview(null);
        return true;
      }
      toastError(error);
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const startEditing = () => {
    if (!review) return;
    setDraftRating(review.rating);
    setDraftComment(review.comment ?? "");
    setIsEditing(true);
  };

  /**
   * Sao dưới bìa. Đang soạn dở (đang sửa, hoặc chưa đánh giá mà đã gõ lời bình) thì chỉ
   * chọn sao trong ô và trả true để cuộn tới ô. Còn lại gửi luôn: chưa có đánh giá thì
   * viết mới chỉ có sao; đã có thì sửa số sao, giữ nguyên lời bình.
   */
  const rateFromCover = (value: number) => {
    if (status !== "ready" || isSaving) return false;

    if (isEditing || (!review && draftComment.trim())) {
      setDraftRating(value);
      return true;
    }

    if (review?.rating === value) return false;

    setPendingRating(value);
    void save({ rating: value, comment: review?.comment }).finally(() =>
      setPendingRating(null),
    );
    return false;
  };

  return {
    status,
    review,
    isEditing,
    isSaving,
    draftRating,
    draftComment,
    // Số sao hiện dưới bìa
    coverRating:
      pendingRating ?? (isEditing || !review ? draftRating : review.rating),
    setDraftRating,
    setDraftComment,
    startEditing,
    cancelEditing: () => setIsEditing(false),
    submit,
    remove,
    retry: () => setAttempt((value) => value + 1),
    rateFromCover,
  };
}

/**
 * Thẻ "Đánh giá" (Figma "Chi tiết sách" + "Đánh giá của bạn (trạng thái)"): ô của mình
 * (khách thì mời đăng nhập) và danh sách đánh giá có lời bình của người khác.
 */
export function ReviewSection({
  ref,
  bookId,
  isGuest,
  my,
}: {
  ref: React.Ref<HTMLDivElement>;
  bookId: string;
  isGuest: boolean;
  my: MyReviewState;
}) {
  return (
    <section className="mt-3 flex flex-col gap-2 rounded-2xl bg-white p-4 md:mt-5 md:rounded-[20px] md:p-8">
      <h2 className="text-lg font-bold md:text-2xl">Đánh giá</h2>
      <div
        ref={ref}
        className="rounded-xl bg-cream/50 p-3.5 md:rounded-2xl md:p-5"
      >
        {isGuest ? <GuestPrompt /> : <MyReviewBox my={my} />}
      </div>
      <ReviewList bookId={bookId} />
    </section>
  );
}

function GuestPrompt() {
  return (
    <div className="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between">
      <p className="text-[15px] font-semibold md:text-lg">
        Đăng nhập để viết đánh giá
      </p>
      <Button asChild className="h-10 rounded-[10px] px-5 text-base font-bold">
        <Link to="/login">Đăng nhập</Link>
      </Button>
    </div>
  );
}

const OUTLINE_BUTTON =
  "h-10 rounded-[10px] border bg-white px-5 text-base font-bold hover:bg-white";

function MyReviewBox({ my }: { my: MyReviewState }) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  if (my.status === "loading") {
    return (
      <div className="flex animate-pulse flex-col gap-3">
        <div className="h-5 w-40 rounded bg-foreground/8" />
        <div className="h-7 w-36 rounded bg-foreground/8" />
      </div>
    );
  }

  if (my.status === "error") {
    return (
      <div className="flex flex-col items-start gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-[15px] font-medium text-foreground/70 md:text-base">
          Không tải được đánh giá của bạn.
        </p>
        <Button
          type="button"
          onClick={my.retry}
          className="h-10 rounded-[10px] px-5 text-base font-bold"
        >
          Thử lại
        </Button>
      </div>
    );
  }

  if (my.review && !my.isEditing) {
    const review = my.review;

    return (
      <div className="flex flex-col gap-2.5 md:gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="text-[15px] font-semibold md:text-lg">
            Đánh giá của bạn
          </p>
          <StarText value={review.rating} className="text-base md:text-lg" />
          <ReviewDate review={review} className="ml-auto" />
        </div>
        {review.comment && <Comment text={review.comment} />}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            onClick={my.startEditing}
            disabled={my.isSaving}
            className={cn(OUTLINE_BUTTON, "border-primary text-primary")}
          >
            Sửa
          </Button>
          <Button
            type="button"
            onClick={() => setIsConfirmingDelete(true)}
            disabled={my.isSaving}
            className={cn(OUTLINE_BUTTON, "border-[#db3333] text-[#db3333]")}
          >
            Xóa
          </Button>
        </div>
        <AppDialog
          open={isConfirmingDelete}
          onOpenChange={setIsConfirmingDelete}
          width={480}
          title="Xóa đánh giá?"
          description="Đánh giá và lời bình của bạn cho sách này sẽ bị xóa hẳn."
        >
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              className={actionButton("secondary")}
              onClick={() => setIsConfirmingDelete(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              className={actionButton("danger")}
              disabled={my.isSaving}
              onClick={() => {
                void my.remove().then((isRemoved) => {
                  if (isRemoved) setIsConfirmingDelete(false);
                });
              }}
            >
              Xóa
            </Button>
          </div>
        </AppDialog>
      </div>
    );
  }

  // Viết mới hoặc đang sửa
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void my.submit();
      }}
      className="flex flex-col gap-2.5 md:gap-3"
    >
      <p className="text-[15px] font-semibold md:text-lg">Đánh giá của bạn</p>
      <StarPicker
        value={my.draftRating}
        onChange={my.setDraftRating}
        className="size-7"
      />
      <textarea
        value={my.draftComment}
        onChange={(event) => my.setDraftComment(event.target.value)}
        maxLength={REVIEW_COMMENT_MAX_LENGTH}
        placeholder="Viết cảm nhận của bạn (không bắt buộc)…"
        rows={4}
        className="w-full resize-y rounded-[10px] border border-foreground/15 bg-white px-3 py-3 text-sm font-medium wrap-anywhere outline-none placeholder:text-foreground/45 focus-visible:border-primary md:px-4 md:py-3.5 md:text-base"
      />
      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <p className="text-[13px] font-medium text-foreground/55 md:text-[15px]">
          {my.draftComment.length.toLocaleString("vi-VN")}/
          {REVIEW_COMMENT_MAX_LENGTH.toLocaleString("vi-VN")}
        </p>
        <div className="flex gap-3">
          {my.isEditing && (
            <Button
              type="button"
              onClick={my.cancelEditing}
              disabled={my.isSaving}
              className={cn(
                OUTLINE_BUTTON,
                "h-11 flex-1 border-foreground/20 text-foreground md:flex-none",
              )}
            >
              Hủy
            </Button>
          )}
          <Button
            type="submit"
            disabled={my.isSaving}
            className="h-11 flex-1 rounded-[10px] px-6 text-base font-bold md:flex-none md:text-lg"
          >
            {my.isSaving ? "Đang lưu…" : my.isEditing ? "Lưu" : "Gửi đánh giá"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/**
 * Danh sách đánh giá có lời bình (BE đã lọc), 10 cái mỗi lần + "Xem thêm". Đổi sắp xếp
 * hoặc lọc sao thì tải lại từ đầu. Bỏ đánh giá của chính mình (đã có ô riêng).
 */
function ReviewList({ bookId }: { bookId: string }) {
  const [sort, setSort] = useState<ReviewSort>("newest");
  // 0 = tất cả số sao
  const [ratingFilter, setRatingFilter] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const key = `${sort}|${ratingFilter}|${attempt}`;
  const [page, setPage] = useState<{
    key: string;
    reviews: BookReview[];
    next?: { afterId: string };
    failed?: boolean;
  } | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const myId = getUserId();

  useEffect(() => {
    let isCurrent = true;

    fetchBookReviews(bookId, { sort, rating: ratingFilter || undefined })
      .then((result) => {
        if (isCurrent) setPage({ key, ...result });
      })
      .catch(() => {
        if (isCurrent) setPage({ key, reviews: [], failed: true });
      });

    return () => {
      isCurrent = false;
    };
  }, [bookId, sort, ratingFilter, key]);

  const loadMore = () => {
    if (!page?.next) return;
    setIsLoadingMore(true);

    fetchBookReviews(bookId, {
      sort,
      rating: ratingFilter || undefined,
      afterId: page.next.afterId,
    })
      .then((result) => {
        // Đã đổi sắp xếp/lọc trong lúc chờ thì bỏ kết quả cũ
        setPage((current) =>
          current?.key === key
            ? {
                key,
                reviews: [...current.reviews, ...result.reviews],
                next: result.next,
              }
            : current,
        );
      })
      // Giữ nguyên `next` để bấm lại được; lỗi hệ thống đã có toast
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  const isLoading = page?.key !== key;
  const reviews =
    page?.reviews.filter((review) => review.user.id !== myId) ?? [];

  return (
    <div className="flex flex-col">
      <div className="flex flex-col gap-2.5 pt-3 pb-1 md:flex-row md:items-center md:gap-4 md:pt-4">
        <label className="relative w-fit">
          <span className="sr-only">Sắp xếp</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as ReviewSort)}
            className="appearance-none rounded-[10px] border border-foreground/15 bg-white py-1.5 pr-8 pl-3 text-sm font-semibold outline-none focus-visible:border-primary md:py-2 md:pl-3.5 md:text-base"
          >
            <option value="newest">Mới nhất</option>
            <option value="oldest">Cũ nhất</option>
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-foreground/60" />
        </label>
        <div className="flex flex-wrap gap-1.5 md:gap-2">
          {[0, 5, 4, 3, 2, 1].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={ratingFilter === value}
              onClick={() => setRatingFilter(value)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[13px] font-semibold md:px-4 md:py-1.5 md:text-[15px]",
                ratingFilter === value
                  ? "border-primary bg-primary font-bold text-white"
                  : "border-foreground/15 bg-white hover:bg-foreground/5",
              )}
            >
              {value === 0 ? "Tất cả" : `${value}★`}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex animate-pulse flex-col gap-4 py-4">
          {[0, 1].map((index) => (
            <div key={index} className="flex gap-3">
              <div className="size-11 shrink-0 rounded-full bg-foreground/8" />
              <div className="flex flex-1 flex-col gap-2">
                <div className="h-4 w-32 rounded bg-foreground/8" />
                <div className="h-4 w-2/3 rounded bg-foreground/8" />
              </div>
            </div>
          ))}
        </div>
      ) : page.failed ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <p className="text-[15px] font-medium text-foreground/60 md:text-base">
            Không tải được danh sách đánh giá.
          </p>
          <Button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="h-10 rounded-[10px] px-6 text-base font-bold"
          >
            Thử lại
          </Button>
        </div>
      ) : (
        <>
          {reviews.length === 0 && !page.next && (
            <p className="py-6 text-center text-[15px] font-medium text-foreground/60 md:text-base">
              {ratingFilter === 0
                ? "Chưa có đánh giá nào. Hãy là người đầu tiên!"
                : `Chưa có đánh giá ${ratingFilter}★ nào.`}
            </p>
          )}
          {reviews.map((review) => (
            <ReviewItem key={review.id} review={review} />
          ))}
          {page.next && (
            <div className="flex justify-center pt-4">
              <Button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="h-11 w-full rounded-[10px] px-10 text-base font-bold md:h-12 md:w-auto md:text-lg"
              >
                {isLoadingMore ? "Đang tải…" : "Xem thêm"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

// Một đánh giá (Figma component "Đánh giá độc giả"); ảnh và tên mở trang cá nhân người viết
function ReviewItem({ review }: { review: BookReview }) {
  return (
    <article className="flex gap-2.5 border-b border-foreground/10 py-3.5 md:gap-3.5 md:py-4.5">
      <Link
        to="/users/$id"
        params={{ id: review.user.id }}
        tabIndex={-1}
        className="h-fit shrink-0"
      >
        <Avatar
          src={imageUrl(review.user.avatarPublicId, "logoSmall")}
          size={44}
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 text-[15px] font-bold wrap-anywhere md:text-[17px]">
            <Link
              to="/users/$id"
              params={{ id: review.user.id }}
              className="hover:underline"
            >
              {review.user.name}
            </Link>
          </p>
          <ReviewDate review={review} />
        </div>
        <StarText value={review.rating} className="text-sm md:text-base" />
        <Comment text={review.comment} />
      </div>
    </article>
  );
}
