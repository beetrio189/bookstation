import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ReportButton } from "@/components/reader/report-button";
import { BookCover } from "@/components/reader/book-card";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { formatDateTime } from "@/lib/moderators";
import { daysLeft } from "@/lib/reader";
import {
  type AnsweredSurvey,
  type AnsweredSurveysPosition,
  fetchAnsweredSurveys,
} from "@/lib/reader-surveys";
import { formatDate, formatNumber } from "@/lib/plans";
import { getRole, getUserId } from "@/lib/session";
import {
  fetchReaderProfile,
  fetchReaderReviews,
  type ReaderProfile,
  type ReaderReview,
  type ReaderReviewPage,
} from "@/lib/users";
import { cn } from "@/lib/utils";
import { Comment, ReviewDate, StarText } from "../books/-book-reviews";
import { PublisherLogo } from "@/components/reader/publisher-logo";

export const Route = createFileRoute("/_reader/users/$id")({
  // Không có: tab Đánh giá. Tab Khảo sát chỉ có khi chính mình xem
  validateSearch: (search: Record<string, unknown>): { tab?: "surveys" } => ({
    tab: search.tab === "surveys" ? "surveys" : undefined,
  }),
  component: ReaderProfilePage,
});

// Trang cá nhân độc giả (Figma "Trang cá nhân độc giả"): thông tin và các đánh giá đã viết
function ReaderProfilePage() {
  const { id } = Route.useParams();
  const { tab } = Route.useSearch();
  // Khảo sát đã trả lời chỉ chính độc giả đó thấy (người khác thấy sẽ lộ phiếu ẩn danh)
  const isSelf = getRole() === "reader" && getUserId() === id;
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
        {getUserId() !== id && (
          <ReportButton
            targetType="users"
            targetId={id}
            targetName={profile.name}
            className="md:self-center"
          />
        )}
      </section>

      {/* key: đổi người hoặc tải lại thì danh sách bắt đầu từ đầu */}
      {isSelf ? (
        tab === "surveys" ? (
          <ProfileSurveys
            key={key}
            tabs={<ProfileTabs profile={profile} active="surveys" />}
          />
        ) : (
          <ProfileReviews
            key={key}
            profile={profile}
            firstPage={result.reviews}
            header={<ProfileTabs profile={profile} active="reviews" />}
          />
        )
      ) : (
        <ProfileReviews
          key={key}
          profile={profile}
          firstPage={result.reviews}
        />
      )}
    </div>
  );
}

// Figma "Trang cá nhân độc giả (chính mình, tab Khảo sát)": tab nằm trên URL (?tab=surveys)
function ProfileTabs({
  profile,
  active,
}: {
  profile: ReaderProfile;
  active: "reviews" | "surveys";
}) {
  const tabClass = (isActive: boolean) =>
    cn(
      "-mb-px border-b-3 pb-2 text-lg transition-colors md:text-[22px]",
      isActive
        ? "border-primary font-bold"
        : "border-transparent font-semibold text-foreground/55 hover:text-foreground",
    );

  return (
    <nav className="mb-1 flex gap-6 border-b border-foreground/12 md:gap-8">
      <Link
        from="/users/$id"
        search={{}}
        replace
        className={tabClass(active === "reviews")}
      >
        Đánh giá ({formatNumber(profile.reviewCount)})
      </Link>
      <Link
        from="/users/$id"
        search={{ tab: "surveys" }}
        replace
        className={tabClass(active === "surveys")}
      >
        Khảo sát
      </Link>
    </nav>
  );
}

function ProfileReviews({
  profile,
  firstPage,
  header,
}: {
  profile: ReaderProfile;
  firstPage: ReaderReviewPage;
  // Chính mình xem: thanh tab thay cho tiêu đề
  header?: ReactNode;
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
      {header ?? (
        <h2 className="text-lg font-bold md:text-2xl">
          Đánh giá ({formatNumber(profile.reviewCount)})
        </h2>
      )}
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

/**
 * Tab "Khảo sát": khảo sát mình đã trả lời, mới gửi trước, 10 mỗi lần ("Xem thêm").
 * Đang mở thì có nút Sửa (mở form điền sẵn); đã kết thúc thì chỉ còn trang thông báo.
 */
function ProfileSurveys({ tabs }: { tabs: ReactNode }) {
  // null = đang tải lần đầu
  const [surveys, setSurveys] = useState<AnsweredSurvey[] | null>(null);
  const [next, setNext] = useState<AnsweredSurveysPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    fetchAnsweredSurveys()
      .then((page) => {
        setSurveys(page.surveys);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, []);

  const loadMore = () => {
    setIsLoadingMore(true);
    fetchAnsweredSurveys(next)
      .then((page) => {
        setSurveys((current) => [...(current ?? []), ...page.surveys]);
        setNext(page.next);
      })
      // Giữ nguyên `next` để bấm lại được
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-white p-4 md:rounded-[20px] md:p-8">
      {tabs}
      {hasError ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-[15px] font-medium text-foreground/60 md:text-base">
            Không tải được danh sách.
          </p>
          <Button
            type="button"
            onClick={() => {
              setHasError(false);
              loadFirstPage();
            }}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        </div>
      ) : surveys === null ? (
        <div className="flex animate-pulse flex-col gap-3 py-3">
          <div className="h-16 rounded-xl bg-foreground/8" />
          <div className="h-16 rounded-xl bg-foreground/8" />
        </div>
      ) : surveys.length === 0 ? (
        <p className="py-3 text-[15px] font-medium text-foreground/60 md:text-base">
          Bạn chưa trả lời khảo sát nào.{" "}
          <Link
            to="/surveys"
            className="font-bold text-primary hover:underline"
          >
            Xem khảo sát đang mở
          </Link>
        </p>
      ) : (
        <>
          <div className="flex flex-col">
            {surveys.map((survey) => (
              <AnsweredSurveyRow key={survey.id} survey={survey} />
            ))}
          </div>
          {next && (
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
    </section>
  );
}

function AnsweredSurveyRow({ survey }: { survey: AnsweredSurvey }) {
  const isRunning = survey.state === "running";
  const days = daysLeft(survey.endsAt);

  return (
    <article className="flex items-center gap-3 border-b border-foreground/10 py-3.5 last:border-b-0 md:gap-4.5 md:py-5">
      <PublisherLogo
        publisher={survey.publisher}
        className="w-10 self-start md:w-12 md:self-center"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Link
          to="/surveys/$surveyId"
          params={{ surveyId: survey.id }}
          className="text-base font-bold wrap-anywhere hover:underline md:text-[19px]"
        >
          {survey.title}
        </Link>
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm font-medium text-foreground/60 md:text-base">
          <span className="wrap-anywhere">
            {survey.publisher.publisherName} · Gửi lúc{" "}
            {formatDateTime(survey.submittedAt)}
          </span>
          {survey.isAnonymous && (
            <span className="rounded-full bg-foreground/8 px-2.5 py-0.5 text-xs font-bold text-foreground/70 md:text-[13px]">
              Ẩn danh
            </span>
          )}
        </p>
        <p
          className={cn(
            "flex items-center gap-2 text-[13px] font-semibold md:text-[15px]",
            !isRunning && "text-foreground/60",
          )}
        >
          <span
            className={cn(
              "size-2.25 shrink-0 rounded-full",
              isRunning ? "bg-[#00b894]" : "bg-[#9a9aa0]",
            )}
          />
          {isRunning
            ? `Đang mở · ${days > 0 ? `Còn ${days} ngày` : "Sắp kết thúc"}`
            : `Đã kết thúc ${formatDate(survey.endsAt)}`}
        </p>
      </div>
      {isRunning && (
        <Button
          asChild
          variant="outline"
          className="h-10 shrink-0 rounded-[10px] border-[1.5px] border-primary bg-white px-4 text-[15px] font-bold text-primary hover:bg-primary/8 hover:text-primary md:h-11 md:px-5.5 md:text-[17px]"
        >
          <Link to="/surveys/$surveyId" params={{ surveyId: survey.id }}>
            Sửa
          </Link>
        </Button>
      )}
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
