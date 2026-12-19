import { ArrowLeft, Trash2 } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { InfoRow } from "@/components/admin/info-row";
import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import {
  ClosingBox,
  DeletedName,
  MarkBadge,
  NewTabLink,
  ReportCloseActions,
  ReportStatusBadge,
} from "@/components/admin/report-parts";
import { actionButton } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/staff";
import { type AdminReportDetail, REPORT_DETAIL_TITLES } from "@/lib/reports";
import { getRole } from "@/lib/session";
import { Comment, StarText } from "../../../_reader/books/-book-reviews";
import { BACK_LINK_CLASS } from "../../publishers/$id/-publisher-detail";

const route = getRouteApi("/admin/reports/$id/");
const NOT_FOUND_STATUS = 404;

/**
 * Figma "Khiếu nại / Chi tiết – …": đích (tình trạng hiện tại, link mở tab mới để xử lý),
 * người gửi, lý do; đang chờ thì "Bác bỏ" / "Đã xử lý", đã đóng thì ai đóng + ghi chú.
 * Khiếu nại đánh giá: hiện nội dung đánh giá hiện tại, KDV xóa được ngay tại đây.
 */
export function ReportDetailPage() {
  const { id } = route.useParams();
  const navigate = route.useNavigate();
  const [detail, setDetail] = useState<AdminReportDetail | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);

  const load = useCallback(() => {
    api<AdminReportDetail>(`/admin/reports/${id}`, { auth: true })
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

  const back = (
    <Link to="/admin/reports" className={BACK_LINK_CLASS}>
      <ArrowLeft className="size-5.5" />
      Quay lại
    </Link>
  );

  if (isNotFound) {
    return (
      <>
        {back}
        <p className="mt-6 rounded-[20px] bg-white px-5 py-6 text-xl font-semibold sm:px-12 sm:py-11">
          Không tìm thấy khiếu nại này.
        </p>
      </>
    );
  }

  if (!detail) {
    return back;
  }

  const { target } = detail;

  return (
    <>
      {back}

      <section className="mt-6 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:gap-7 sm:px-12 sm:py-11">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[26px] font-bold sm:text-[30px]">
            {REPORT_DETAIL_TITLES[detail.targetType]}
          </h1>
          <ReportStatusBadge status={detail.status} />
        </div>

        <hr className="border-foreground/10" />

        <dl className="flex flex-col gap-4.5 text-lg">
          <InfoRow label="Đối tượng">
            <TargetValue detail={detail} />
          </InfoRow>
          <InfoRow label="Người gửi">
            {detail.reporterId ? (
              <NewTabLink href={`/admin/readers/${detail.reporterId}`}>
                {detail.reporterName}
              </NewTabLink>
            ) : detail.reporterName === "Hệ thống moderation" ? (
              detail.reporterName
            ) : (
              <DeletedName name={detail.reporterName} />
            )}
          </InfoRow>
          <InfoRow label="Ngày gửi">{formatDateTime(detail.createdAt)}</InfoRow>
          <InfoRow label="Lý do">
            <span className="whitespace-pre-line">{detail.description}</span>
          </InfoRow>
        </dl>

        {detail.targetType === "book_reviews" && target.exists && (
          <CurrentReview detail={detail} onDeleted={load} />
        )}

        {detail.status === "pending" ? (
          <ReportCloseActions
            basePath={`/admin/reports/${id}`}
            onChanged={load}
            onGone={() => {
              toast.error("Khiếu nại này không còn");
              void navigate({ to: "/admin/reports" });
            }}
          />
        ) : (
          <ClosingBox status={detail.status} closing={detail} />
        )}
      </section>
    </>
  );
}

// Đích: còn thì link mở tab mới + nhãn tình trạng; đã bị xóa thì chỉ còn tên lúc gửi
function TargetValue({ detail }: { detail: AdminReportDetail }) {
  const { target } = detail;

  if (!target.exists) {
    return <DeletedName name={detail.targetName} />;
  }

  if (detail.targetType === "book_reviews") {
    return <span>{detail.targetName}</span>;
  }

  const href =
    detail.targetType === "users"
      ? `/admin/readers/${detail.targetId}`
      : `/admin/publishers/${detail.targetId}`;

  return (
    <span className="flex flex-wrap items-center gap-2.5">
      <NewTabLink href={href}>{detail.targetName}</NewTabLink>
      {target.status === "locked" && <MarkBadge>Bị khóa</MarkBadge>}
      {target.publisherStatus === "suspended" && (
        <MarkBadge>Đình chỉ</MarkBadge>
      )}
    </span>
  );
}

/**
 * Nội dung đánh giá hiện tại + link mở trang sách ghim đúng đánh giá (tab mới; sách đang
 * ẩn thì không mở được nên không có link). Chỉ KDV xóa đánh giá.
 */
function CurrentReview({
  detail,
  onDeleted,
}: {
  detail: AdminReportDetail;
  onDeleted: () => void;
}) {
  const { target } = detail;
  const [isDeleting, setIsDeleting] = useState(false);
  const canDelete = getRole() === "moderator";

  if (!target.exists) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-foreground/10 bg-foreground/3 px-5 py-5 sm:px-7 sm:py-6">
      <p className="text-lg font-bold text-foreground/60">Đánh giá hiện tại</p>
      <div className="flex flex-col gap-1">
        <p className="text-[17px] font-bold wrap-anywhere">
          {target.authorId ? (
            <NewTabLink href={`/admin/readers/${target.authorId}`}>
              {target.authorName}
            </NewTabLink>
          ) : (
            target.authorName
          )}
        </p>
        <StarText value={target.rating ?? 0} className="text-base" />
        {target.comment ? (
          <Comment text={target.comment} />
        ) : (
          <p className="text-base font-medium text-foreground/50">
            (Không có lời bình)
          </p>
        )}
      </div>
      <div className="flex flex-col gap-3 border-t border-foreground/10 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-[17px] font-semibold wrap-anywhere text-foreground/80">
            Sách: {target.bookTitle}
            {target.bookHidden && (
              <span className="ml-2.5 inline-block align-middle">
                <MarkBadge tone="muted">Đang ẩn</MarkBadge>
              </span>
            )}
          </p>
          {!target.bookHidden && target.bookSlug && (
            <NewTabLink
              href={`/books/${target.bookSlug}?review=${detail.targetId}`}
            >
              Xem đánh giá trong trang sách
            </NewTabLink>
          )}
        </div>
        {canDelete && (
          <Button
            type="button"
            onClick={() => setIsDeleting(true)}
            className={actionButton("dangerOutline")}
          >
            <Trash2 />
            Xóa đánh giá
          </Button>
        )}
      </div>

      {canDelete && (
        <NoteConfirmDialog
          open={isDeleting}
          onOpenChange={setIsDeleting}
          title={`Xóa đánh giá của ${target.authorName} cho “${target.bookTitle}”?`}
          description="Xóa cả số sao lẫn lời bình; điểm sách sẽ được tính lại. Người viết sẽ nhận email kèm lý do bên dưới. Khiếu nại vẫn chờ bạn đánh dấu đã xử lý."
          placeholder="VD: Lời lẽ xúc phạm"
          confirmLabel="Xóa đánh giá"
          kind="danger"
          classify={Boolean(target.comment)}
          submit={(note, label) =>
            api(`/admin/reviews/${detail.targetId}`, {
              method: "DELETE",
              auth: true,
              silent: true,
              body: { note, label: label ?? "other" },
            })
          }
          onDone={() => {
            toast.success("Đã xóa đánh giá");
            onDeleted();
          }}
          onGone={() => {
            toast.error("Đánh giá này không còn");
            onDeleted();
          }}
        />
      )}
    </div>
  );
}
