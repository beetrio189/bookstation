import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/plans";
import type { QuestionResults, SurveyQuestion } from "@/lib/surveys";
import { PieChart } from "./-pie-chart";

// Còn cách đáy khung ít hơn chừng này px thì tải tiếp câu tự luận
const LOAD_MORE_THRESHOLD = 120;

type ParagraphResults = Extract<QuestionResults, { questionType: "paragraph" }>;

/** Câu tự luận: khung cuộn như Google Forms, cuộn gần đáy thì tự tải tiếp 20 câu */
function ParagraphAnswers({
  url,
  first,
}: {
  url: string;
  first: ParagraphResults;
}) {
  const [answers, setAnswers] = useState(first.answers);
  const [next, setNext] = useState(first.next?.afterId);
  const loading = useRef(false);

  const loadMore = () => {
    if (!next || loading.current) return;
    loading.current = true;

    api<QuestionResults>(`${url}?afterId=${next}`, { auth: true })
      .then((page) => {
        if (page.questionType !== "paragraph") return;
        setAnswers((prev) => [...prev, ...page.answers]);
        setNext(page.next?.afterId);
      })
      .catch(() => undefined)
      .finally(() => {
        loading.current = false;
      });
  };

  if (answers.length === 0) {
    return (
      <p className="pt-3 text-[17px] font-medium text-foreground/50">
        Chưa có câu trả lời nào.
      </p>
    );
  }

  return (
    <div
      onScroll={(event) => {
        const box = event.currentTarget;
        if (
          box.scrollHeight - box.scrollTop - box.clientHeight <
          LOAD_MORE_THRESHOLD
        ) {
          loadMore();
        }
      }}
      className="mt-3.5 flex max-h-90 flex-col gap-2 overflow-y-auto pr-1"
    >
      {answers.map((item) => (
        <p
          key={item.id}
          className="rounded-xl bg-foreground/4 px-5 py-3.5 text-[17px] font-medium whitespace-pre-line wrap-anywhere"
        >
          {item.answer}
        </p>
      ))}
      {next && (
        <button
          type="button"
          onClick={loadMore}
          className="self-center py-2 text-[15px] font-bold text-primary hover:underline"
        >
          Tải thêm câu trả lời
        </button>
      )}
    </div>
  );
}

/** Một câu hỏi: chỉ gọi API khi thẻ cuộn tới gần màn hình */
function QuestionResult({
  surveyId,
  question,
}: {
  surveyId: string;
  question: SurveyQuestion;
}) {
  const ref = useRef<HTMLElement>(null);
  const [result, setResult] = useState<QuestionResults | null>();
  const url = `/publisher/surveys/${surveyId}/questions/${question.id}/results`;

  const load = useCallback(() => {
    api<QuestionResults>(url, { auth: true })
      .then(setResult)
      .catch(() => setResult(null));
  }, [url]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          load();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(node);

    return () => observer.disconnect();
  }, [load]);

  return (
    <section
      ref={ref}
      className="flex flex-col gap-1.5 rounded-[20px] bg-white px-5 py-6 sm:px-8 sm:py-7"
    >
      <h3 className="text-xl font-bold wrap-anywhere">{question.question}</h3>
      <p className="text-base font-semibold text-foreground/55">
        {result ? `${formatNumber(result.answeredCount)} câu trả lời` : " "}
      </p>
      {result === undefined && (
        <p className="pt-3 text-[17px] font-medium text-foreground/50">
          Đang tải...
        </p>
      )}
      {result === null && (
        <p className="pt-3 text-[17px] font-medium text-foreground/50">
          Không tải được kết quả câu này.{" "}
          <button
            type="button"
            onClick={load}
            className="font-bold text-primary hover:underline"
          >
            Thử lại
          </button>
        </p>
      )}
      {result?.questionType === "multiple_choice" &&
        (result.answeredCount === 0 ? (
          <p className="pt-3 text-[17px] font-medium text-foreground/50">
            Chưa có câu trả lời nào.
          </p>
        ) : (
          <PieChart items={result.choices} />
        ))}
      {result?.questionType === "paragraph" && (
        <ParagraphAnswers url={url} first={result} />
      )}
    </section>
  );
}

// Figma "NXB / Khảo sát / Kết quả – Tóm tắt"
export function SurveySummary({
  surveyId,
  questions,
}: {
  surveyId: string;
  questions: SurveyQuestion[];
}) {
  return (
    <div className="flex flex-col gap-6">
      {questions.map((question) => (
        // key gồm loại câu: đổi loại thì tải lại kết quả
        <QuestionResult
          key={`${question.id}-${question.questionType}`}
          surveyId={surveyId}
          question={question}
        />
      ))}
    </div>
  );
}
