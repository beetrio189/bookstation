import { ChevronDown, Plus, Search } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pagination } from "@/components/admin/pagination";
import { actionButton } from "@/components/app-dialog";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/plans";
import { getRole } from "@/lib/session";
import {
  periodDates,
  SURVEY_STATES,
  type PublisherSurveyItem,
  type PublisherSurveyPage,
  type SurveyState,
} from "@/lib/surveys";
import { cn } from "@/lib/utils";
import { DeleteSurveyDialog } from "./-delete-survey-dialog";
import { HiddenBadge, SurveyStateLabel } from "./-survey-state";
import { SurveyVisibilityDialog } from "./-survey-visibility-dialog";

const route = getRouteApi("/publisher/surveys/");
const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

// Từ xl là bảng theo Figma; hẹp hơn thì mỗi dòng thành một thẻ. Chủ NXB không có cột thao tác
const EDITOR_COLUMNS =
  "xl:grid-cols-[minmax(0,1fr)_170px_250px_120px_290px] xl:gap-x-5";
const OWNER_COLUMNS =
  "xl:grid-cols-[minmax(0,1fr)_170px_250px_120px] xl:gap-x-5";
const SMALL_BUTTON =
  "rounded-[10px] border-2 px-5 py-1.5 text-base font-bold transition-colors";

// Theo Figma "NXB / Khảo sát / Danh sách" (+ "chủ NXB xem")
export function SurveysList() {
  const { page = 1, q = "", state } = route.useSearch();
  const navigate = route.useNavigate();
  const isEditor = getRole() === "editor";
  const columns = isEditor ? EDITOR_COLUMNS : OWNER_COLUMNS;
  const [input, setInput] = useState(q);
  // Gắn kết quả với bộ lọc đã gọi: đổi trang / lọc thì biết dữ liệu đang hiện đã cũ
  const [result, setResult] = useState<{
    key: string;
    data: PublisherSurveyPage;
  }>();
  const [deleting, setDeleting] = useState<PublisherSurveyItem | null>(null);
  const [toggling, setToggling] = useState<PublisherSurveyItem | null>(null);
  const key = `${page}|${q}|${state ?? ""}`;

  const load = useCallback(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      ...(q && { q }),
      ...(state && { state }),
    });

    api<PublisherSurveyPage>(`/publisher/surveys?${params}`, { auth: true })
      .then((data) => setResult({ key: `${page}|${q}|${state ?? ""}`, data }))
      .catch(() => undefined);
  }, [page, q, state]);

  useEffect(load, [load]);

  // Gõ xong 300ms mới tìm, tìm lại từ trang 1
  useEffect(() => {
    const keyword = input.trim();

    if (keyword === q) {
      return;
    }

    const timer = setTimeout(() => {
      void navigate({
        search: (prev) => ({
          ...prev,
          q: keyword || undefined,
          page: undefined,
        }),
        replace: true,
      });
    }, SEARCH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [input, q, navigate]);

  const data = result?.data;

  // Trang trên URL vượt quá số trang (vừa xóa bớt, sửa tay URL): về trang cuối
  useEffect(() => {
    if (data && data.total > 0 && page > data.totalPages) {
      void navigate({
        search: (prev) => ({ ...prev, page: data.totalPages }),
        replace: true,
      });
    }
  }, [data, page, navigate]);

  const handleGone = () => {
    toast.error("Khảo sát này không còn tồn tại");
    load();
  };

  const isStale = result?.key !== key;
  const isFiltered = q !== "" || state !== undefined;

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Khảo sát
      </h1>

      <div className="mt-5 flex flex-col gap-4 sm:mt-7 xl:flex-row xl:items-center xl:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-4 sm:flex-row sm:gap-6">
          <label className="flex h-14 w-full min-w-0 items-center gap-3 rounded-[20px] border-2 border-foreground bg-white/60 px-5 focus-within:border-primary sm:max-w-110 sm:flex-1">
            <Search className="size-5.5 shrink-0" />
            <input
              type="search"
              value={input}
              maxLength={100}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Tìm theo tiêu đề..."
              aria-label="Tìm theo tiêu đề"
              className="w-full bg-transparent text-lg font-medium outline-none placeholder:text-foreground/50"
            />
          </label>
          <label className="relative flex h-14 w-full items-center rounded-[20px] border-2 border-foreground bg-white/60 focus-within:border-primary sm:w-75">
            <span className="sr-only">Lọc theo trạng thái</span>
            <select
              value={state ?? ""}
              onChange={(event) =>
                void navigate({
                  search: (prev) => ({
                    ...prev,
                    state: (event.target.value as SurveyState) || undefined,
                    page: undefined,
                  }),
                  replace: true,
                })
              }
              className="h-full w-full appearance-none bg-transparent pr-12 pl-5 text-lg font-semibold outline-none"
            >
              <option value="">Trạng thái: Tất cả</option>
              {SURVEY_STATES.map((item) => (
                <option key={item.value} value={item.value}>
                  Trạng thái: {item.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-5 size-5.5" />
          </label>
        </div>
        {isEditor && (
          <Link
            to="/publisher/surveys/new"
            className={cn(
              actionButton("primary"),
              "inline-flex shrink-0 items-center self-end bg-primary text-white hover:bg-primary/85 xl:self-auto",
            )}
          >
            <Plus strokeWidth={2.5} />
            Tạo khảo sát
          </Link>
        )}
      </div>

      <div
        className={cn(
          "mt-6 overflow-hidden rounded-[20px] bg-white transition-opacity sm:mt-8",
          isStale && data && "opacity-60",
        )}
      >
        <div
          className={cn(
            "hidden h-14 items-center bg-foreground/4 px-7 text-base font-bold text-foreground/60 xl:grid",
            columns,
          )}
        >
          <span>Khảo sát</span>
          <span>Trạng thái</span>
          <span>Thời gian</span>
          <span>Số trả lời</span>
          {isEditor && <span className="sr-only">Thao tác</span>}
        </div>

        {!data && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            Đang tải...
          </p>
        )}
        {data?.items.length === 0 && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            {isFiltered
              ? "Không tìm thấy khảo sát nào khớp với từ khóa và trạng thái đã chọn."
              : "Chưa có khảo sát nào."}
          </p>
        )}

        {data?.items.map((survey) => (
          <div
            key={survey.id}
            className={cn(
              "flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-foreground/8 px-5 py-4 xl:grid xl:min-h-19 xl:px-7 xl:py-2",
              columns,
            )}
          >
            <span className="flex min-w-0 flex-1 basis-full flex-col gap-0.5 sm:basis-0">
              <span className="flex min-w-0 items-center gap-2.5">
                <Link
                  to="/publisher/surveys/$surveyId"
                  params={{ surveyId: survey.id }}
                  title={survey.title}
                  className="truncate text-lg font-bold hover:text-primary hover:underline"
                >
                  {survey.title}
                </Link>
                {survey.status === "hidden" && <HiddenBadge />}
              </span>
              <span className="text-[15px] font-medium text-foreground/60">
                {formatNumber(survey.questionCount)} câu hỏi
              </span>
              {/* Dạng thẻ: trạng thái, thời gian, số trả lời xếp dưới tiêu đề */}
              <span className="flex flex-wrap items-center gap-x-2 text-[15px] font-medium text-foreground/60 xl:hidden">
                <SurveyStateLabel state={survey.state} />·
                <span>{periodDates(survey.startsAt, survey.endsAt)}</span>·
                <span>{formatNumber(survey.answerCount)} trả lời</span>
              </span>
            </span>
            <SurveyStateLabel
              state={survey.state}
              className="hidden text-lg font-semibold xl:inline-flex"
            />
            <span className="hidden text-lg font-medium xl:block">
              {periodDates(survey.startsAt, survey.endsAt)}
            </span>
            <span className="hidden text-lg font-medium xl:block">
              {formatNumber(survey.answerCount)}
            </span>
            {isEditor && (
              <span className="flex justify-end gap-2.5">
                <Link
                  to="/publisher/surveys/$surveyId/edit"
                  params={{ surveyId: survey.id }}
                  className={cn(
                    SMALL_BUTTON,
                    "border-foreground hover:bg-foreground/5",
                  )}
                >
                  Sửa
                </Link>
                <button
                  type="button"
                  onClick={() => setToggling(survey)}
                  className={cn(
                    SMALL_BUTTON,
                    "w-26 border-foreground px-0 hover:bg-foreground/5",
                  )}
                >
                  {survey.status === "hidden" ? "Hiện lại" : "Ẩn"}
                </button>
                <button
                  type="button"
                  onClick={() => setDeleting(survey)}
                  className={cn(
                    SMALL_BUTTON,
                    "border-[#ff6d6d] text-[#ff6d6d] hover:bg-[#ff6d6d]/8",
                  )}
                >
                  Xóa
                </button>
              </span>
            )}
          </div>
        ))}
      </div>

      {data && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          totalPages={data.totalPages}
          unit="khảo sát"
          onChange={(next) =>
            void navigate({
              search: (prev) => ({
                ...prev,
                page: next > 1 ? next : undefined,
              }),
            })
          }
        />
      )}

      {toggling && (
        <SurveyVisibilityDialog
          survey={toggling}
          onClose={() => setToggling(null)}
          onDone={() => {
            toast.success(
              toggling.status === "hidden"
                ? `Đã hiện lại khảo sát "${toggling.title}"`
                : `Đã ẩn khảo sát "${toggling.title}"`,
            );
            load();
          }}
          onGone={handleGone}
        />
      )}
      {deleting && (
        <DeleteSurveyDialog
          survey={deleting}
          onClose={() => setDeleting(null)}
          onDone={() => {
            toast.success(`Đã xóa khảo sát "${deleting.title}"`);
            load();
          }}
          onGone={handleGone}
        />
      )}
    </>
  );
}
