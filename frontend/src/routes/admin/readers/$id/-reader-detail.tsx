import { ArrowLeft, LockKeyhole, LockKeyholeOpen, Trash2 } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { InfoRow } from "@/components/admin/info-row";
import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { actionButton } from "@/components/app-dialog";
import { Avatar } from "@/components/avatar";
import { BookCover } from "@/components/reader/book-card";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { formatDateTime } from "@/lib/staff";
import { formatNumber } from "@/lib/plans";
import { LOGIN_METHOD_LABELS, type ReaderDetail } from "@/lib/readers";
import { getRole } from "@/lib/session";
import {
  fetchReaderReviews,
  type ReaderReview,
  type ReaderReviewPage,
} from "@/lib/users";
import { cn } from "@/lib/utils";
import {
  Comment,
  ReviewDate,
  StarText,
} from "../../../_reader/books/-book-reviews";
import { BACK_LINK_CLASS } from "../../publishers/$id/-publisher-detail";

const route = getRouteApi("/admin/readers/$id/");
const NOT_FOUND_STATUS = 404;

const BADGE = "w-fit rounded-full px-3 py-1.5 text-[15px] font-bold";

type Action = "lock" | "unlock" | "delete";

/**
 * Figma "Độc giả / Chi tiết (KDV xem | admin xem)" và các hộp thoại xác nhận. Chỉ admin
 * khóa / mở khóa / xóa tài khoản; chỉ KDV xóa từng đánh giá.
 */
export function ReaderDetailPage() {
  const { id } = route.useParams();
  const navigate = route.useNavigate();
  const isAdmin = getRole() === "admin";
  const isModerator = getRole() === "moderator";
  const [detail, setDetail] = useState<ReaderDetail | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);
  const [action, setAction] = useState<Action | null>(null);

  const load = useCallback(() => {
    api<ReaderDetail>(`/admin/readers/${id}`, { auth: true })
      .then((data) => {
        setDetail(data);
        setIsNotFound(false);
      })
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === NOT_FOUND_STATUS) {
          setIsNotFound(true);
        }
      });
  }, [id]);

  useEffect(load, [load]);

  const toList = () => void navigate({ to: "/admin/readers" });

  // Đã bị xóa (bởi người khác) trong lúc đang xem
  const handleGone = () => {
    toast.error("Độc giả này không còn tồn tại");
    toList();
  };

  const back = (
    <Link to="/admin/readers" className={BACK_LINK_CLASS}>
      <ArrowLeft className="size-5.5" />
      Quay lại
    </Link>
  );

  if (isNotFound) {
    return (
      <>
        {back}
        <p className="mt-6 rounded-[20px] bg-white px-5 py-6 text-xl font-semibold sm:px-12 sm:py-11">
          Không tìm thấy độc giả này.
        </p>
      </>
    );
  }

  if (!detail) {
    return back;
  }

  const isLocked = detail.status === "locked";
  const dialogProps = (kind: Action) => ({
    open: action === kind,
    onOpenChange: (open: boolean) => setAction(open ? kind : null),
    onGone: handleGone,
  });
  const post = (path: string) => (note: string) =>
    api(`/admin/readers/${id}/${path}`, {
      method: "POST",
      auth: true,
      silent: true,
      body: { note },
    });

  return (
    <>
      {back}

      <section className="mt-6 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:gap-8 sm:px-12 sm:py-11">
        {isLocked && (
          <p className="rounded-xl bg-[#ff6d6d]/10 px-4.5 py-3.5 text-base/[1.4] font-semibold text-[#ff6d6d]">
            Tài khoản độc giả này đang bị khóa, không đăng nhập được. Đánh giá
            cũ vẫn hiện và vẫn được tính điểm.
          </p>
        )}

        <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center sm:gap-8">
          <Avatar
            src={imageUrl(detail.avatarPublicId, "logoLarge")}
            size={120}
          />
          <div className="flex min-w-0 flex-col gap-2.5">
            <h1 className="text-[28px] font-bold wrap-anywhere sm:text-[32px]">
              {detail.name}
            </h1>
            <p className="text-xl font-medium break-all text-foreground/75">
              {detail.notificationEmail}
            </p>
            {isLocked ? (
              <span className={cn(BADGE, "bg-[#ff6d6d]/14 text-[#ff6d6d]")}>
                Đã khóa
              </span>
            ) : (
              <span className={cn(BADGE, "bg-foreground/14")}>Hoạt động</span>
            )}
          </div>
        </div>

        <hr className="border-foreground/10" />

        <dl className="flex flex-col gap-4.5 text-lg">
          <InfoRow label="Email thông báo">
            {detail.notificationEmailVerified ? (
              <span className={cn(BADGE, "bg-primary/14 text-primary")}>
                Đã xác minh
              </span>
            ) : (
              <span className={cn(BADGE, "bg-[#ff6d6d]/14 text-[#ff6d6d]")}>
                Chưa xác minh
              </span>
            )}
          </InfoRow>
          <InfoRow label="Đăng nhập">
            {detail.providers
              .map(({ provider }) => LOGIN_METHOD_LABELS[provider])
              .join(" · ")}
          </InfoRow>
          <InfoRow label="Số đánh giá">
            {formatNumber(detail.reviewCount)}
          </InfoRow>
          <InfoRow label="Ngày tạo">{formatDateTime(detail.createdAt)}</InfoRow>
          <InfoRow label="Cập nhật">{formatDateTime(detail.updatedAt)}</InfoRow>
          <InfoRow label="Giới thiệu">
            {detail.bio ?? (
              <span className="text-foreground/45">Chưa có giới thiệu</span>
            )}
          </InfoRow>
        </dl>

        {isAdmin && (
          <div className="flex flex-col gap-3.5 sm:flex-row sm:flex-wrap">
            {isLocked ? (
              <Button
                className={actionButton("primary")}
                onClick={() => setAction("unlock")}
              >
                <LockKeyholeOpen />
                Mở khóa tài khoản
              </Button>
            ) : (
              <Button
                className={actionButton("danger")}
                onClick={() => setAction("lock")}
              >
                <LockKeyhole />
                Khóa tài khoản
              </Button>
            )}
            <Button
              className={actionButton("dangerOutline")}
              onClick={() => setAction("delete")}
            >
              <Trash2 />
              Xóa tài khoản
            </Button>
          </div>
        )}
      </section>

      <ReaderReviews
        key={id}
        reader={detail}
        canDelete={isModerator}
        onDeleted={() =>
          setDetail((current) =>
            current
              ? {
                  ...current,
                  reviewCount: Math.max(0, current.reviewCount - 1),
                }
              : current,
          )
        }
      />

      <NoteConfirmDialog
        {...dialogProps("lock")}
        title={`Khóa tài khoản ${detail.name}?`}
        description="Độc giả sẽ bị đăng xuất ngay và không đăng nhập được. Đánh giá cũ vẫn hiện và vẫn được tính điểm. Độc giả sẽ nhận email kèm lý do bên dưới."
        placeholder="VD: Đăng nhiều đánh giá quảng cáo"
        confirmLabel="Khóa tài khoản"
        kind="danger"
        submit={post("lock")}
        onDone={() => {
          toast.success(`Đã khóa tài khoản ${detail.name}`);
          load();
        }}
      />
      <NoteConfirmDialog
        {...dialogProps("unlock")}
        title={`Mở khóa tài khoản ${detail.name}?`}
        description="Độc giả đăng nhập lại được ngay. Độc giả sẽ nhận email kèm lý do bên dưới."
        placeholder="VD: Đã xác minh, tài khoản không vi phạm"
        confirmLabel="Mở khóa tài khoản"
        submit={post("unlock")}
        onDone={() => {
          toast.success(`Đã mở khóa tài khoản ${detail.name}`);
          load();
        }}
      />
      {isAdmin && (
        <NoteConfirmDialog
          {...dialogProps("delete")}
          title={`Xóa tài khoản ${detail.name}?`}
          description={`Xóa luôn ${formatNumber(detail.reviewCount)} đánh giá và các câu trả lời khảo sát của độc giả này; điểm các sách sẽ được tính lại. Không hoàn tác được.`}
          placeholder="VD: Tài khoản rác, vi phạm nhiều lần"
          confirmLabel="Xóa tài khoản"
          kind="danger"
          submit={(note) =>
            api(`/admin/readers/${id}`, {
              method: "DELETE",
              auth: true,
              silent: true,
              body: { note },
            })
          }
          onDone={() => {
            toast.success(`Đã xóa tài khoản ${detail.name}`);
            toList();
          }}
        />
      )}
    </>
  );
}

/**
 * Đánh giá của độc giả (GET /users/:id/reviews, 10 mỗi lần + "Xem thêm"), kể cả trên sách
 * ẩn. Chưa có đánh giá nào thì không gọi API. KDV xóa được từng đánh giá: xóa xong bỏ khỏi
 * danh sách ngay, không tải lại.
 */
function ReaderReviews({
  reader,
  canDelete,
  onDeleted,
}: {
  reader: ReaderDetail;
  canDelete: boolean;
  onDeleted: () => void;
}) {
  const hasReviews = reader.reviewCount > 0;
  const [page, setPage] = useState<ReaderReviewPage | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [deleting, setDeleting] = useState<ReaderReview | null>(null);

  useEffect(() => {
    if (hasReviews) {
      fetchReaderReviews(reader.id)
        .then(setPage)
        .catch(() => undefined);
    }
    // Chỉ tải lần đầu; số đánh giá giảm khi xóa không cần tải lại
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reader.id]);

  const loadMore = () => {
    if (!page?.next) return;
    setIsLoadingMore(true);

    fetchReaderReviews(reader.id, page.next.afterId)
      .then((result) =>
        setPage((current) => ({
          reviews: [...(current?.reviews ?? []), ...result.reviews],
          next: result.next,
        })),
      )
      // Giữ nguyên `next` để bấm lại được; lỗi hệ thống đã có toast
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  const removeFromList = (reviewId: string) => {
    setPage((current) =>
      current
        ? {
            ...current,
            reviews: current.reviews.filter((review) => review.id !== reviewId),
          }
        : current,
    );
    onDeleted();
  };

  return (
    <section className="mt-6 flex flex-col gap-2 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-11">
      <h2 className="text-xl font-bold sm:text-2xl">
        Đánh giá ({formatNumber(reader.reviewCount)})
      </h2>
      {!hasReviews || page?.reviews.length === 0 ? (
        <p className="text-base font-medium text-foreground/60 sm:text-lg">
          Chưa có đánh giá.
        </p>
      ) : !page ? (
        <p className="text-base font-medium text-foreground/50 sm:text-lg">
          Đang tải...
        </p>
      ) : (
        <div className="flex flex-col">
          {page.reviews.map((review) => (
            <AdminReviewItem
              key={review.id}
              review={review}
              onDelete={canDelete ? () => setDeleting(review) : undefined}
            />
          ))}
        </div>
      )}
      {page?.next && (
        <div className="flex justify-center pt-4">
          <Button
            type="button"
            onClick={loadMore}
            disabled={isLoadingMore}
            className="h-11 w-full rounded-[10px] px-10 text-base font-bold sm:h-12 sm:w-auto sm:text-lg"
          >
            {isLoadingMore ? "Đang tải…" : "Xem thêm"}
          </Button>
        </div>
      )}

      {canDelete && deleting && (
        <NoteConfirmDialog
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          title={`Xóa đánh giá của ${reader.name} cho “${deleting.book.title}”?`}
          description="Xóa cả số sao lẫn lời bình; điểm sách sẽ được tính lại. Người viết sẽ nhận email kèm lý do bên dưới."
          placeholder="VD: Lời lẽ xúc phạm"
          confirmLabel="Xóa đánh giá"
          kind="danger"
          classify={Boolean(deleting.comment)}
          submit={(note, label) =>
            api(`/admin/reviews/${deleting.id}`, {
              method: "DELETE",
              auth: true,
              silent: true,
              body: { note, label: label ?? "other" },
            })
          }
          onDone={() => {
            toast.success("Đã xóa đánh giá");
            removeFromList(deleting.id);
          }}
          onGone={() => {
            toast.error("Đánh giá này không còn");
            removeFromList(deleting.id);
          }}
        />
      )}
    </section>
  );
}

/**
 * Một đánh giá (Figma "Đánh giá (quản trị)"). Tên sách mở trang sách ở tab mới, ghim đánh
 * giá này lên đầu (?review=); sách ẩn / NXB bị đình chỉ thì bìa mờ, không bấm được.
 */
function AdminReviewItem({
  review,
  onDelete,
}: {
  review: ReaderReview;
  onDelete?: () => void;
}) {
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
  const linkProps = {
    to: "/books/$slug",
    params: { slug: book.slug },
    search: { review: review.id },
    target: "_blank",
    rel: "noopener",
  } as const;

  return (
    <article className="flex items-start gap-3 border-b border-foreground/10 py-3.5 sm:gap-5 sm:py-4.5">
      <div className="w-15 shrink-0 sm:w-20">
        {book.canOpenBook ? (
          <Link {...linkProps} tabIndex={-1}>
            {cover}
          </Link>
        ) : (
          cover
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 sm:gap-1">
        <div className="flex items-baseline justify-between gap-3">
          <p
            className={cn(
              "min-w-0 text-base font-bold wrap-anywhere sm:text-lg",
              !book.canOpenBook && "text-foreground/45",
            )}
          >
            {book.canOpenBook ? (
              <Link {...linkProps} className="hover:underline">
                {book.title}
              </Link>
            ) : (
              book.title
            )}
          </p>
          <ReviewDate review={review} />
        </div>
        <p className="text-sm font-medium wrap-anywhere text-foreground/60 sm:text-[15px]">
          {book.authors.join(", ")}
        </p>
        <StarText value={review.rating} className="text-sm sm:text-base" />
        {review.comment && <Comment text={review.comment} />}
        {onDelete && (
          <Button
            type="button"
            onClick={onDelete}
            className={cn(
              actionButton("dangerOutline"),
              "mt-2 h-10 self-end px-4.5",
            )}
          >
            <Trash2 />
            Xóa
          </Button>
        )}
      </div>
    </article>
  );
}
