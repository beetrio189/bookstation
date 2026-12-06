import { Link } from "@tanstack/react-router";
import { ChevronRight, Timer } from "lucide-react";
import type { ReactNode } from "react";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { formatDateTime } from "@/lib/moderators";
import { daysLeft } from "@/lib/reader";
import type { ReaderSurvey } from "@/lib/reader-surveys";

// Khung giữa trang khảo sát (Figma rộng 800)
export const SURVEY_PAGE_CLASS =
  "mx-auto flex w-full max-w-[832px] flex-col gap-3.5 px-4 pt-3 md:gap-5 md:pt-12";

export const CARD_CLASS = "rounded-2xl bg-white p-4.5 md:rounded-[20px] md:p-8";

export function SurveyBreadcrumb({ title }: { title?: string }) {
  return (
    <nav className="flex min-w-0 items-center gap-1 text-sm font-medium text-foreground/60 md:text-lg">
      <Link
        to="/"
        className="shrink-0 font-semibold text-primary hover:underline"
      >
        Trang chủ
      </Link>
      <ChevronRight className="size-4 shrink-0" />
      <Link to="/surveys" className="shrink-0 hover:underline">
        Khảo sát đang mở
      </Link>
      {title && (
        <>
          <ChevronRight className="size-4 shrink-0" />
          <span className="truncate">{title}</span>
        </>
      )}
    </nav>
  );
}

/**
 * Thẻ đầu trang: NXB (chữ thường, trang NXB chưa có), tiêu đề, mô tả; đang chạy thì
 * thêm hạn và dòng "bắt buộc", `children` nằm cuối thẻ (vd. thông báo đã kết thúc).
 */
export function SurveyInfoCard({
  survey,
  children,
}: {
  survey: ReaderSurvey;
  children?: ReactNode;
}) {
  const days = daysLeft(survey.endsAt);

  return (
    <section className={`flex flex-col gap-2 md:gap-3 ${CARD_CLASS}`}>
      <div className="flex items-center gap-3">
        <PublisherLogo publisher={survey.publisher} className="w-9 md:w-11" />
        <span className="truncate text-[15px] font-bold md:text-lg">
          {survey.publisher.publisherName}
        </span>
      </div>
      <h1 className="text-2xl font-bold wrap-anywhere md:text-[32px]">
        {survey.title}
      </h1>
      {survey.description && (
        <p className="text-[15px] font-medium whitespace-pre-line wrap-anywhere text-foreground/60 md:text-[17px]">
          {survey.description}
        </p>
      )}
      {survey.state === "running" && (
        <>
          <p className="flex flex-wrap items-center gap-1.5 text-sm font-semibold text-foreground/60 md:text-base">
            <Timer className="size-4" />
            {days > 0 ? `Còn ${days} ngày` : "Sắp kết thúc"} · Kết thúc{" "}
            {formatDateTime(survey.endsAt)}
          </p>
          <p className="text-[13px] font-medium text-foreground/60 md:text-[15px]">
            Tất cả câu hỏi đều bắt buộc.
          </p>
        </>
      )}
      {children}
    </section>
  );
}

// Thông báo giữa trang (không tìm thấy, lỗi tải) kèm một nút
export function SurveyPageMessage({
  text,
  action,
}: {
  text: string;
  action: ReactNode;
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

export function SurveySkeleton() {
  return (
    <div className={`${SURVEY_PAGE_CLASS} animate-pulse`}>
      <div className="h-6 w-1/2 rounded bg-foreground/8" />
      <div className="h-48 rounded-[20px] bg-foreground/8" />
      <div className="h-40 rounded-[20px] bg-foreground/8" />
    </div>
  );
}
