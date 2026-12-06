import { createFileRoute } from "@tanstack/react-router";
import { SurveyResults } from "../-survey-results";

export interface SurveyResultsSearch {
  // Không có: tab Tóm tắt
  tab?: "individual";
  // Phiếu đang xem ở tab Cá nhân, từ 1
  n?: number;
}

// Trang kết quả (chủ NXB và biên tập viên); tab và số phiếu nằm trên URL
export const Route = createFileRoute("/publisher/surveys/$surveyId/")({
  validateSearch: (search: Record<string, unknown>): SurveyResultsSearch => {
    const n = Number(search.n);

    return {
      tab: search.tab === "individual" ? "individual" : undefined,
      n: Number.isInteger(n) && n > 1 ? n : undefined,
    };
  },
  head: () => ({ meta: [{ title: "Kết quả khảo sát | BookStation" }] }),
  component: SurveyResults,
});
