import { Timer } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { daysLeft, type SurveySummary } from "@/lib/reader";

const JOIN_CLASS =
  "shrink-0 rounded-[10px] bg-primary px-4 py-2 text-[15px] font-bold text-white hover:bg-primary-light md:px-6 md:py-3 md:text-lg";

function TimeLeft({ endsAt }: { endsAt: string }) {
  const days = daysLeft(endsAt);

  return (
    <span className="flex shrink-0 items-center gap-1.5 text-[13px] font-semibold text-foreground/60 md:text-base">
      <Timer className="size-4" />
      {days > 0 ? `Còn ${days} ngày` : "Sắp kết thúc"}
    </span>
  );
}

// Thẻ "Khảo sát đang mở" ở trang chủ: NXB, tiêu đề, mô tả, số ngày còn lại, nút Tham gia.
// Khách vẫn vào xem được; trang làm khảo sát mới mời đăng nhập.
export function SurveyCard({ survey }: { survey: SurveySummary }) {
  return (
    <article className="flex flex-col gap-2.5 rounded-2xl bg-white p-4.5 shadow-[0_4px_16px_rgba(0,0,0,0.06)] md:gap-4 md:p-7">
      <div className="flex items-center gap-3">
        <PublisherLogo publisher={survey.publisher} className="w-9 md:w-11" />
        <Link
          to="/publishers/$slug"
          params={{ slug: survey.publisher.slug }}
          className="truncate text-[15px] font-bold md:text-lg hover:underline"
        >
          {survey.publisher.publisherName}
        </Link>
      </div>
      <h3 className="text-lg font-bold wrap-anywhere md:text-2xl">
        {survey.title}
      </h3>
      {survey.description && (
        <p className="line-clamp-2 text-sm font-medium wrap-anywhere text-foreground/60 md:text-[17px]">
          {survey.description}
        </p>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-1">
        <TimeLeft endsAt={survey.endsAt} />
        <Link
          to="/surveys/$surveyId"
          params={{ surveyId: survey.id }}
          className={JOIN_CLASS}
        >
          Tham gia
        </Link>
      </div>
    </article>
  );
}

// Figma "Khảo sát đang mở (xem tất cả)": thẻ nằm ngang, một cột; mobile thì hạn + nút xuống cuối
export function SurveyRow({ survey }: { survey: SurveySummary }) {
  return (
    <article className="flex flex-col gap-2.5 rounded-2xl bg-white p-4 md:flex-row md:items-center md:gap-8 md:rounded-[20px] md:px-7 md:py-6">
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:gap-2.5">
        <div className="flex items-center gap-3">
          <PublisherLogo publisher={survey.publisher} className="w-8 md:w-10" />
          <Link
            to="/publishers/$slug"
            params={{ slug: survey.publisher.slug }}
            className="truncate text-[15px] font-bold md:text-[17px] hover:underline"
          >
            {survey.publisher.publisherName}
          </Link>
        </div>
        <h2 className="text-lg font-bold wrap-anywhere md:text-2xl">
          <Link
            to="/surveys/$surveyId"
            params={{ surveyId: survey.id }}
            className="hover:underline"
          >
            {survey.title}
          </Link>
        </h2>
        {survey.description && (
          <p className="line-clamp-2 text-sm font-medium wrap-anywhere text-foreground/60 md:text-[17px]">
            {survey.description}
          </p>
        )}
      </div>
      <div className="flex items-center justify-between gap-3 md:flex-col md:items-end md:gap-3.5">
        <TimeLeft endsAt={survey.endsAt} />
        <Link
          to="/surveys/$surveyId"
          params={{ surveyId: survey.id }}
          className={JOIN_CLASS}
        >
          Tham gia
        </Link>
      </div>
    </article>
  );
}
