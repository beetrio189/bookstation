import { createFileRoute } from "@tanstack/react-router";
import { searchString } from "@/lib/search";
import { SURVEY_STATES, type SurveyState } from "@/lib/surveys";
import { SurveysList } from "./-surveys-list";

export interface SurveysSearch {
  page?: number;
  q?: string;
  state?: SurveyState;
}

// Chủ NXB và biên tập viên; trang, từ khóa, trạng thái nằm trên URL
export const Route = createFileRoute("/publisher/surveys/")({
  validateSearch: (search: Record<string, unknown>): SurveysSearch => {
    const page = Number(search.page);
    const state = searchString(search.state);

    return {
      page: Number.isInteger(page) && page > 1 ? page : undefined,
      q: searchString(search.q)?.slice(0, 100),
      state: SURVEY_STATES.some((item) => item.value === state)
        ? (state as SurveyState)
        : undefined,
    };
  },
  head: () => ({ meta: [{ title: "Khảo sát | BookStation" }] }),
  component: SurveysList,
});
