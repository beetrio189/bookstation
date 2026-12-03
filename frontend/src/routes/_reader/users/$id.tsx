import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { BookCover } from "@/components/reader/book-card";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { formatDate, formatNumber } from "@/lib/plans";
import {
  fetchReaderProfile,
  fetchReaderReviews,
  type ReaderProfile,
  type ReaderReview,
  type ReaderReviewPage,
} from "@/lib/users";
import { cn } from "@/lib/utils";
import { Comment, ReviewDate, StarText } from "../books/-book-reviews";

export const Route = createFileRoute("/_reader/users/$id")({
  component: ReaderProfilePage,
});

// Trang cá nhân độc giả (Figma "Trang cá nhân độc giả"): thông tin và các đánh giá đã viết
function ReaderProfilePage() {
  const { id } = Route.useParams();
  // Mỗi lần tải (đổi người hoặc bấm Thử lại) có một key; kết quả khác key = đang tải
  const [attempt, setAttempt] = useState(0);
  const key = `${id}#${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    profile?: ReaderProfile;
    reviews?: ReaderReviewPage;
    error?: "notFound" | "error";
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;

    Promise.all([fetchReaderProfile(id), fetchReaderReviews(id)])
      .then(([profile, reviews]) => {
        if (isCurrent) setResult({ key, profile, reviews });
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
  }, [id, key]);

  useEffect(() => {
    if (result?.profile) {
      document.title = `${result.profile.name} – BookStation`;
    }
  }, [result]);

  if (result?.key !== key) {
    return <ProfileSkeleton />;
  }

  if (!result.profile || !result.reviews) {
    const isNotFound = result.error === "notFound";

    return (
      <div className="flex flex-col items-center gap-4 px-4 py-20 text-center">
        <p className="text-base font-medium text-foreground/60 md:text-lg">
          {isNotFound
            ? "Không tìm thấy độc giả này."
            : "Không tải được thông tin."}
        </p>
        {isNotFound ? (
          <Button
            asChild
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            <Link to="/">Về trang chủ</Link>
          </Button>
        ) : (
          <Button
            type="button"
            onClick={() => setAttempt((value) => value + 1)}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        )}
      </div>
    );
  }

  const { profile } = result;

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
        <span className="truncate">{profile.name}</span>
      </nav>

      <section className="flex flex-col items-center gap-3 rounded-2xl bg-white p-5 text-center md:flex-row md:gap-7 md:rounded-[20px] md:p-8 md:text-left">
        <Avatar
          src={imageUrl(profile.avatarPublicId, "logoLarge")}
          size={120}
          className="max-md:size-24!"
        />
        <div className="flex w-full min-w-0 flex-col gap-1.5 md:gap-2">
          <h1 className="text-2xl font-bold wrap-anywhere md:text-[32px]">
            {profile.name}
          </h1>
          <p className="text-[15px] font-medium text-foreground/60 md:text-[17px]">
            {formatNumber(profile.reviewCount)} đánh giá · Tham gia{" "}
            {formatDate(profile.createdAt)}
          </p>
          {profile.bio && (
            <p className="text-[15px] font-medium wrap-anywhere whitespace-pre-line text-foreground/80 md:text-[17px]">
              {profile.bio}
            </p>
          )}
        </div>
      </section>

      {/* key: đổi người hoặc tải lại thì danh sách bắt đầu từ đầu */}
      <ProfileReviews key={key} profile={profile} firstPage={result.reviews} />
    </div>
  );
}

function ProfileReviews({
  profile,
  firstPage,
}: {
  profile: ReaderProfile;
  firstPage: ReaderReviewPage;
}) {
  const [page, setPage] = useState(firstPage);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const loadMore = () => {
    if (!page.next) return;
    setIsLoadingMore(true);

    fetchReaderReviews(profile.id, page.next.afterId)
      .then((result) =>
        setPage((current) => ({
          reviews: [...current.reviews, ...result.reviews],
          next: result.next,
        })),
      )
      // Giữ nguyên `next` để bấm lại được; lỗi hệ thống đã có toast
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 md:rounded-[20px] md:p-8">
      <h2 className="text-lg font-bold md:text-2xl">
        Đánh giá ({formatNumber(profile.reviewCount)})
      </h2>
      {page.reviews.length === 0 && (
        <p className="text-[15px] font-medium text-foreground/60 md:text-base">
          Độc giả này chưa có đánh giá nào.
        </p>
      )}
      <div className="flex flex-col">
        {page.reviews.map((review) => (
          <ProfileReview key={review.id} review={review} />
        ))}
      </div>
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
    </section>
  );
}

// Figma component "Đánh giá (trang cá nhân)"; sách không xem được: bìa mờ, tên xám, không bấm được
function ProfileReview({ review }: { review: ReaderReview }) {
  const { book } = review;
  const cover = (
    <BookCover
      book={{
        title: book.title,
        coverUrl: coverUrl(book.coverPublicId, "card"),
      }}
      className={cn(
        "rounded-md shadow-none",
        !book.canOpenBook && "opacity-40",
      )}
    />
  );

  return (
    <article className="flex items-start gap-3 border-b border-foreground/10 py-3.5 md:gap-5 md:py-4.5">
      <div className="w-15 shrink-0 md:w-20">
        {book.canOpenBook ? (
          <Link to="/books/$slug" params={{ slug: book.slug }} tabIndex={-1}>
            {cover}
          </Link>
        ) : (
          cover
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <p
            className={cn(
              "min-w-0 text-base font-bold wrap-anywhere md:text-lg",
              !book.canOpenBook && "text-foreground/45",
            )}
          >
            {book.canOpenBook ? (
              <Link
                to="/books/$slug"
                params={{ slug: book.slug }}
                className="hover:underline"
              >
                {book.title}
              </Link>
            ) : (
              book.title
            )}
          </p>
          <ReviewDate review={review} />
        </div>
        <p className="text-sm font-medium wrap-anywhere text-foreground/60 md:text-[15px]">
          {book.authors.join(", ")}
        </p>
        <StarText value={review.rating} className="text-sm md:text-base" />
        {review.comment && <Comment text={review.comment} />}
      </div>
    </article>
  );
}

// Khung xám giữ chỗ lúc tải
function ProfileSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-[1432px] animate-pulse flex-col gap-6 px-4 pt-3 md:pt-20">
      <div className="h-46 rounded-[20px] bg-foreground/8" />
      <div className="h-80 rounded-[20px] bg-foreground/8" />
    </div>
  );
}
