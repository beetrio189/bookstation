import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { SurveyForm } from "./-survey-form";

// Chỉ biên tập viên tạo khảo sát; chủ NXB mở link thẳng thì về danh sách
export const Route = createFileRoute("/publisher/surveys/new")({
  beforeLoad: () => {
    if (getRole() !== "editor") {
      throw redirect({ to: "/publisher/surveys" });
    }
  },
  head: () => ({ meta: [{ title: "Tạo khảo sát | BookStation" }] }),
  component: () => <SurveyForm />,
});
