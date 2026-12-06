import { useCallback, useEffect, useState } from "react";
import { api, ApiError, isSystemError } from "@/lib/api";
import type { PublisherSurveyDetail } from "@/lib/surveys";

/**
 * Chi tiết khảo sát của NXB. undefined: đang tải; null: không có (đã xóa, của NXB khác,
 * id sai). `reload` tải lại sau khi ẩn / hiện.
 */
export function useSurvey(surveyId: string) {
  const [survey, setSurvey] = useState<PublisherSurveyDetail | null>();

  const reload = useCallback(() => {
    api<PublisherSurveyDetail>(`/publisher/surveys/${surveyId}`, { auth: true })
      .then(setSurvey)
      .catch((cause: unknown) => {
        if (cause instanceof ApiError && !isSystemError(cause.status)) {
          setSurvey(null);
        }
      });
  }, [surveyId]);

  useEffect(reload, [reload]);

  return { survey, reload };
}
