import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { SurveyRow } from "@/components/reader/survey-card";
import { Button } from "@/components/ui/button";
import {
  fetchOpenSurveys,
  type OpenSurveysPosition,
  type SurveySummary,
} from "@/lib/reader";

export const Route = createFileRoute("/_reader/surveys/")({
  head: () => ({ meta: [{ title: "Khảo sát đang mở – BookStation" }] }),
  component: OpenSurveysPage,
});

function SurveyRowSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-2.5 rounded-2xl bg-white p-4 md:rounded-[20px] md:px-7 md:py-6">
      <div className="h-5 w-1/4 rounded bg-foreground/8" />
      <div className="h-6 w-1/2 rounded bg-foreground/8" />
      <div className="h-4 w-2/3 rounded bg-foreground/8" />
    </div>
  );
}

/**
 * Figma "Khảo sát đang mở (xem tất cả)": một cột, sắp hết hạn trước, 10 khảo sát mỗi
 * lần, "Xem thêm" lấy tiếp từ `next` (keyset) như trang Sách mới.
 */
function OpenSurveysPage() {
  // null = đang tải lần đầu
  const [surveys, setSurveys] = useState<SurveySummary[] | null>(null);
  const [next, setNext] = useState<OpenSurveysPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    fetchOpenSurveys()
      .then((page) => {
        setSurveys(page.surveys);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, []);

  const retry = () => {
    setHasError(false);
    loadFirstPage();
  };

  const loadMore = () => {
    setIsLoadingMore(true);
    fetchOpenSurveys(next)
      .then((page) => {
        setSurveys((current) => [...(current ?? []), ...page.surveys]);
        setNext(page.next);
      })
      // Giữ nguyên `next` để bấm lại được
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <div className="mx-auto flex w-full max-w-[1032px] flex-col gap-3 px-4 pt-3 md:gap-4 md:pt-12">
      <nav className="flex items-center gap-1 text-sm font-medium text-foreground/60 md:text-lg">
        <Link to="/" className="font-semibold text-primary hover:underline">
          Trang chủ
        </Link>
        <ChevronRight className="size-4" />
        <span>Khảo sát đang mở</span>
      </nav>
      <h1 className="text-xl font-bold uppercase md:text-[28px]">
        Khảo sát đang mở
      </h1>

      {hasError ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-base font-medium text-foreground/60 md:text-lg">
            Không tải được danh sách khảo sát.
          </p>
          <Button
            type="button"
            onClick={retry}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        </div>
      ) : surveys === null ? (
        <div className="flex flex-col gap-3 md:gap-4">
          <SurveyRowSkeleton />
          <SurveyRowSkeleton />
          <SurveyRowSkeleton />
        </div>
      ) : surveys.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-4 py-12 text-center md:rounded-[20px]">
          <p className="text-base font-medium text-foreground/60 md:text-lg">
            Hiện chưa có khảo sát nào đang mở.
          </p>
          <Button
            asChild
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            <Link to="/">Về trang chủ</Link>
          </Button>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 md:gap-4">
            {surveys.map((survey) => (
              <SurveyRow key={survey.id} survey={survey} />
            ))}
          </div>
          {next && (
            <div className="flex justify-center pt-2 md:pt-4">
              <Button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="h-12 w-full rounded-[10px] px-10 text-base font-bold md:w-auto md:text-lg"
              >
                {isLoadingMore ? "Đang tải…" : "Xem thêm"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
