import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { SurveyForm } from "../-survey-form";
import { SurveyLoading, SurveyNotFound } from "../-survey-not-found";
import { useSurvey } from "../-use-survey";

// Chỉ biên tập viên sửa; chủ NXB mở link thẳng thì về trang kết quả
export const Route = createFileRoute("/publisher/surveys/$surveyId/edit")({
  beforeLoad: ({ params }) => {
    if (getRole() !== "editor") {
      throw redirect({
        to: "/publisher/surveys/$surveyId",
        params: { surveyId: params.surveyId },
      });
    }
  },
  head: () => ({ meta: [{ title: "Sửa khảo sát | BookStation" }] }),
  component: EditSurveyPage,
});

function EditSurveyPage() {
  const { surveyId } = Route.useParams();
  const { survey } = useSurvey(surveyId);

  if (survey === undefined) return <SurveyLoading />;
  if (survey === null) return <SurveyNotFound />;

  // key: đổi khảo sát (id trên URL) thì form bắt đầu lại từ dữ liệu mới
  return <SurveyForm key={survey.id} survey={survey} />;
}
