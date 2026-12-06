import { ArrowLeft, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { actionButton } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/plans";
import { getRole } from "@/lib/session";
import { periodFull } from "@/lib/surveys";
import { cn } from "@/lib/utils";
import { DeleteSurveyDialog } from "./-delete-survey-dialog";
import { SurveyLoading, SurveyNotFound } from "./-survey-not-found";
import { SurveyResponses } from "./-survey-responses";
import { HiddenBadge, SurveyStateLabel } from "./-survey-state";
import { SurveySummary } from "./-survey-summary";
import { SurveyVisibilityDialog } from "./-survey-visibility-dialog";
import { useSurvey } from "./-use-survey";

const route = getRouteApi("/publisher/surveys/$surveyId/");

/**
 * Figma "NXB / Khảo sát / Kết quả – Tóm tắt" và "Kết quả – Cá nhân" (+ "chủ NXB xem":
 * không có nút Sửa / Ẩn / Xóa).
 */
export function SurveyResults() {
  const { surveyId } = route.useParams();
  const { tab, n = 1 } = route.useSearch();
  const navigate = useNavigate();
  const routeNavigate = route.useNavigate();
  const isEditor = getRole() === "editor";
  const { survey, reload } = useSurvey(surveyId);
  const [isToggling, setIsToggling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const setPosition = useCallback(
    (position: number) =>
      void routeNavigate({
        search: (prev) => ({ ...prev, n: position > 1 ? position : undefined }),
        replace: true,
      }),
    [routeNavigate],
  );

  if (survey === undefined) return <SurveyLoading />;
  if (survey === null) return <SurveyNotFound />;

  const handleGone = () => {
    toast.error("Khảo sát này không còn tồn tại");
    void navigate({ to: "/publisher/surveys" });
  };

  const tabClass = (active: boolean) =>
    cn(
      "-mb-px border-b-3 pb-2 text-xl transition-colors",
      active
        ? "border-primary font-bold"
        : "border-transparent font-semibold text-foreground/55 hover:text-foreground",
    );

  return (
    <>
      <div className="mt-5 flex flex-col gap-4 sm:mt-7 xl:flex-row xl:items-start xl:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Link
            to="/publisher/surveys"
            className="flex items-center gap-2 text-base font-semibold text-foreground/70 hover:text-foreground"
          >
            <ArrowLeft className="size-4.5" />
            Quay lại danh sách
          </Link>
          <div className="flex min-w-0 flex-wrap items-center gap-4">
            <h1 className="text-[28px] font-bold wrap-anywhere sm:text-[32px]">
              {survey.title}
            </h1>
            {survey.status === "hidden" && <HiddenBadge />}
          </div>
          <p className="flex flex-wrap items-center gap-x-2 text-[17px] font-semibold text-foreground/70">
            <SurveyStateLabel state={survey.state} />·
            <span>{periodFull(survey.startsAt, survey.endsAt)}</span>·
            <span>{formatNumber(survey.answerCount)} người trả lời</span>
          </p>
          {survey.description && (
            <p className="max-w-240 text-[17px] font-medium whitespace-pre-line text-foreground/70 wrap-anywhere">
              {survey.description}
            </p>
          )}
        </div>
        {isEditor && (
          <div className="flex shrink-0 flex-wrap gap-3.5 xl:mt-9">
            <Link
              to="/publisher/surveys/$surveyId/edit"
              params={{ surveyId: survey.id }}
              className={cn(
                actionButton("secondary"),
                "inline-flex items-center justify-center",
              )}
            >
              <Pencil />
              Sửa
            </Link>
            <Button
              type="button"
              className={actionButton("secondary")}
              onClick={() => setIsToggling(true)}
            >
              {survey.status === "hidden" ? <Eye /> : <EyeOff />}
              {survey.status === "hidden" ? "Hiện lại" : "Ẩn khảo sát"}
            </Button>
            <Button
              type="button"
              className={actionButton("dangerOutline")}
              onClick={() => setIsDeleting(true)}
            >
              <Trash2 />
              Xóa khảo sát
            </Button>
          </div>
        )}
      </div>

      <nav className="mt-6 flex gap-8 border-b border-foreground/12">
        <Link
          from="/publisher/surveys/$surveyId/"
          search={{}}
          replace
          className={tabClass(tab === undefined)}
        >
          Tóm tắt
        </Link>
        <Link
          from="/publisher/surveys/$surveyId/"
          search={{ tab: "individual" }}
          replace
          className={tabClass(tab === "individual")}
        >
          Cá nhân
        </Link>
      </nav>

      <div className="mt-7">
        {tab === "individual" ? (
          <SurveyResponses
            surveyId={survey.id}
            questions={survey.questions}
            position={n}
            onPositionChange={setPosition}
          />
        ) : (
          <SurveySummary surveyId={survey.id} questions={survey.questions} />
        )}
      </div>

      {isToggling && (
        <SurveyVisibilityDialog
          survey={survey}
          onClose={() => setIsToggling(false)}
          onDone={() => {
            toast.success(
              survey.status === "hidden"
                ? `Đã hiện lại khảo sát "${survey.title}"`
                : `Đã ẩn khảo sát "${survey.title}"`,
            );
            reload();
          }}
          onGone={handleGone}
        />
      )}
      {isDeleting && (
        <DeleteSurveyDialog
          survey={{ ...survey, questionCount: survey.questions.length }}
          onClose={() => setIsDeleting(false)}
          onDone={() => {
            toast.success(`Đã xóa khảo sát "${survey.title}"`);
            void navigate({ to: "/publisher/surveys" });
          }}
          onGone={handleGone}
        />
      )}
    </>
  );
}
