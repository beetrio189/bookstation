import { createFileRoute, Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/moderators";
import { fetchReaderSurvey, type ReaderSurvey } from "@/lib/reader-surveys";
import {
  CARD_CLASS,
  SURVEY_PAGE_CLASS,
  SurveyBreadcrumb,
  SurveyPageMessage,
  SurveySkeleton,
} from "../-survey-info";

export const Route = createFileRoute("/_reader/surveys/$surveyId/sent")({
  head: () => ({ meta: [{ title: "Đã gửi phiếu – BookStation" }] }),
  component: SurveySentPage,
});

/**
 * Figma "Làm khảo sát / Đã gửi phiếu (màn cảm ơn)": sau khi gửi hoặc sửa phiếu (như
 * Google Forms). URL riêng nên tải lại vẫn ở màn này; tên và hạn lấy lại từ khảo sát.
 */
function SurveySentPage() {
  const { surveyId } = Route.useParams();
  const [result, setResult] = useState<{
    id: string;
    survey?: ReaderSurvey;
    error?: "notFound" | "error";
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;

    fetchReaderSurvey(surveyId)
      .then((survey) => {
        if (isCurrent) setResult({ id: surveyId, survey });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setResult({
            id: surveyId,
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
  }, [surveyId]);

  if (result?.id !== surveyId) {
    return <SurveySkeleton />;
  }

  const { survey } = result;

  if (!survey) {
    return (
      <SurveyPageMessage
        text={
          result.error === "notFound"
            ? "Không tìm thấy khảo sát này."
            : "Không tải được khảo sát."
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

  const isRunning = survey.state === "running";

  return (
    <div className={SURVEY_PAGE_CLASS}>
      <SurveyBreadcrumb title={survey.title} />
      <section
        className={`flex flex-col items-center gap-3 text-center md:gap-3.5 md:p-10 ${CARD_CLASS}`}
      >
        <span className="flex size-16 items-center justify-center rounded-full bg-[#00b894]/15 text-[#008a17] md:size-18">
          <Check className="size-8 md:size-9" strokeWidth={3} />
        </span>
        <h1 className="text-xl font-bold md:text-[28px]">
          Đã ghi nhận câu trả lời của bạn
        </h1>
        <p className="text-base font-semibold wrap-anywhere text-foreground/60 md:text-lg">
          {survey.title} · {survey.publisher.publisherName}
        </p>
        <p className="text-[15px] font-medium text-foreground/60 md:text-[17px]">
          {isRunning
            ? `Bạn có thể sửa câu trả lời tới khi khảo sát kết thúc (${formatDateTime(survey.endsAt)}).`
            : "Khảo sát đã kết thúc."}
        </p>
        <div className="flex w-full flex-col gap-3 pt-2 md:w-auto md:flex-row md:gap-3.5">
          {isRunning && (
            <Button
              asChild
              variant="outline"
              className="h-12 rounded-[10px] border-[1.5px] border-primary bg-white px-8 text-base font-bold text-primary hover:bg-primary/8 hover:text-primary md:text-lg"
            >
              <Link to="/surveys/$surveyId" params={{ surveyId: survey.id }}>
                Sửa câu trả lời
              </Link>
            </Button>
          )}
          <Button
            asChild
            className="h-12 rounded-[10px] px-8 text-base font-bold md:text-lg"
          >
            <Link to="/">Về trang chủ</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
