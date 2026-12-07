import { ArrowLeft } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { InfoRow } from "@/components/admin/info-row";
import {
  ClosingBox,
  DeletedName,
  MarkBadge,
  NewTabLink,
  ReportCloseActions,
  ReportStatusBadge,
} from "@/components/admin/report-parts";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/moderators";
import type { PublisherReportDetail } from "@/lib/reports";
import { BACK_LINK_CLASS } from "../../../admin/publishers/$id/-publisher-detail";

const route = getRouteApi("/publisher/reports/$id/");
const NOT_FOUND_STATUS = 404;

/**
 * Figma "NXB / Khiếu nại / Chi tiết": tên sách lúc báo cáo (link trang sửa sách để xử lý),
 * người gửi (trang cá nhân công khai, tab mới), lý do; đóng khiếu nại như khu quản trị.
 */
export function PublisherReportDetailPage() {
  const { id } = route.useParams();
  const navigate = route.useNavigate();
  const [detail, setDetail] = useState<PublisherReportDetail | null>(null);
  const [isNotFound, setIsNotFound] = useState(false);

  const load = useCallback(() => {
    api<PublisherReportDetail>(`/publisher/reports/${id}`, { auth: true })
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
    <Link to="/publisher/reports" className={BACK_LINK_CLASS}>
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

  return (
    <>
      {back}

      <section className="mt-6 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:gap-7 sm:px-12 sm:py-11">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-[26px] font-bold sm:text-[30px]">
            Khiếu nại sách
          </h1>
          <ReportStatusBadge status={detail.status} />
        </div>

        <hr className="border-foreground/10" />

        <dl className="flex flex-col gap-4.5 text-lg">
          <InfoRow label="Sách">
            <span className="flex flex-wrap items-center gap-2.5">
              <Link
                to="/publisher/books/$bookId/edit"
                params={{ bookId: detail.targetId }}
                className="font-bold wrap-anywhere text-primary hover:underline"
              >
                {detail.targetName}
              </Link>
              {detail.bookStatus === "hidden" && (
                <MarkBadge tone="muted">Đang ẩn</MarkBadge>
              )}
            </span>
          </InfoRow>
          <InfoRow label="Người gửi">
            {detail.reporterId ? (
              <NewTabLink href={`/users/${detail.reporterId}`}>
                {detail.reporterName}
              </NewTabLink>
            ) : (
              <DeletedName name={detail.reporterName} />
            )}
          </InfoRow>
          <InfoRow label="Ngày gửi">{formatDateTime(detail.createdAt)}</InfoRow>
          <InfoRow label="Lý do">
            <span className="whitespace-pre-line">{detail.description}</span>
          </InfoRow>
        </dl>

        {detail.status === "pending" ? (
          <ReportCloseActions
            basePath={`/publisher/reports/${id}`}
            onChanged={load}
            onGone={() => {
              toast.error("Khiếu nại này không còn");
              void navigate({ to: "/publisher/reports" });
            }}
          />
        ) : (
          <ClosingBox status={detail.status} closing={detail} />
        )}
      </section>
    </>
  );
}
