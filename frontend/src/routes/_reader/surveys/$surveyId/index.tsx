import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { formatDateTime } from "@/lib/moderators";
import { formatNumber } from "@/lib/plans";
import {
  fetchMyBallot,
  fetchReaderSurvey,
  PARAGRAPH_MAX,
  READER_SURVEY_ERROR_CODES,
  type ReaderSurvey,
  type ReaderSurveyQuestion,
  saveBallot,
  type SurveyBallot,
} from "@/lib/reader-surveys";
import { getRole } from "@/lib/session";
import { cn } from "@/lib/utils";
import {
  CARD_CLASS,
  SURVEY_PAGE_CLASS,
  SurveyBreadcrumb,
  SurveyInfoCard,
  SurveyPageMessage,
  SurveySkeleton,
} from "../-survey-info";

export const Route = createFileRoute("/_reader/surveys/$surveyId/")({
  component: SurveyPage,
});

/**
 * Trang làm khảo sát (Figma "Làm khảo sát …"). Khách xem được câu hỏi nhưng phải đăng
 * nhập mới trả lời; độc giả đã gửi thì form điền sẵn phiếu cũ để sửa. Khảo sát đã kết
 * thúc chỉ còn thông tin chung (BE không trả câu hỏi).
 */
function SurveyPage() {
  const { surveyId } = Route.useParams();
  // Quản trị/NXB vào khu độc giả chỉ để xem
  const isReader = getRole() === "reader";
  // Mỗi lần tải (đổi khảo sát, bấm Thử lại, gửi gặp khảo sát vừa đổi) có một key
  const [attempt, setAttempt] = useState(0);
  const key = `${surveyId}#${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    survey?: ReaderSurvey;
    ballot?: SurveyBallot | null;
    error?: "notFound" | "error";
  } | null>(null);

  useEffect(() => {
    let isCurrent = true;

    fetchReaderSurvey(surveyId)
      .then(async (survey) => {
        const ballot =
          isReader && survey.state === "running"
            ? await fetchMyBallot(surveyId)
            : null;

        if (isCurrent) setResult({ key, survey, ballot });
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          setResult({
            key,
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
  }, [surveyId, key, isReader]);

  useEffect(() => {
    if (result?.survey) {
      document.title = `${result.survey.title} – BookStation`;
    }
  }, [result]);

  const reload = () => setAttempt((value) => value + 1);

  if (result?.key !== key) {
    return <SurveySkeleton />;
  }

  const { survey } = result;

  if (!survey) {
    return result.error === "notFound" ? (
      <SurveyPageMessage
        text="Không tìm thấy khảo sát này. Có thể khảo sát đã bị xóa, bị ẩn hoặc chưa bắt đầu."
        action={
          <Button
            asChild
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            <Link to="/surveys">Xem khảo sát đang mở</Link>
          </Button>
        }
      />
    ) : (
      <SurveyPageMessage
        text="Không tải được khảo sát."
        action={
          <Button
            type="button"
            onClick={reload}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        }
      />
    );
  }

  if (survey.state === "ended" || !survey.questions) {
    return (
      <div className={SURVEY_PAGE_CLASS}>
        <SurveyBreadcrumb title={survey.title} />
        <SurveyInfoCard survey={survey}>
          <div className="mt-1 flex flex-col gap-1.5 border-t border-foreground/10 pt-3.5 md:gap-2 md:pt-4">
            <p className="text-lg font-bold md:text-xl">
              Khảo sát đã kết thúc vào {formatDateTime(survey.endsAt)}.
            </p>
            <p className="text-[15px] font-medium text-foreground/60 md:text-[17px]">
              Khảo sát này không còn nhận câu trả lời. Cảm ơn bạn đã quan tâm.
            </p>
            <div className="pt-2">
              <Button
                asChild
                variant="outline"
                className="h-11 rounded-[10px] border-[1.5px] border-primary bg-white px-8 text-base font-bold text-primary hover:bg-primary/8 hover:text-primary"
              >
                <Link to="/">Về trang chủ</Link>
              </Button>
            </div>
          </div>
        </SurveyInfoCard>
      </div>
    );
  }

  return (
    <SurveyForm
      key={key}
      survey={survey}
      questions={survey.questions}
      ballot={result.ballot ?? null}
      isReader={isReader}
      onReload={reload}
    />
  );
}

/**
 * Câu trả lời ban đầu từ phiếu cũ: câu chọn có chữ không còn trong lựa chọn thì để
 * trống và đánh dấu "đã bị thay đổi"; câu chọn đổi sang tự luận thì chèn chữ cũ vào ô.
 */
function fromBallot(
  questions: ReaderSurveyQuestion[],
  previous: Record<string, string>,
) {
  const answers: Record<string, string> = {};
  const stale = new Set<string>();

  for (const question of questions) {
    const answer = previous[question.id];
    if (answer === undefined || answer === "") continue;

    if (
      question.questionType === "multiple_choice" &&
      !(question.options ?? []).includes(answer)
    ) {
      stale.add(question.id);
    } else {
      answers[question.id] = answer;
    }
  }

  return { answers, stale };
}

function SurveyForm({
  survey,
  questions: initialQuestions,
  ballot: initialBallot,
  isReader,
  onReload,
}: {
  survey: ReaderSurvey;
  questions: ReaderSurveyQuestion[];
  ballot: SurveyBallot | null;
  isReader: boolean;
  onReload: () => void;
}) {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState(initialQuestions);
  const [ballot, setBallot] = useState(initialBallot);
  const [initial] = useState(() =>
    fromBallot(
      initialQuestions,
      Object.fromEntries(
        (initialBallot?.answers ?? []).map((item) => [
          item.questionId,
          item.answer,
        ]),
      ),
    ),
  );
  const [answers, setAnswers] = useState(initial.answers);
  const [stale, setStale] = useState(initial.stale);
  const [missing, setMissing] = useState<Set<string>>(new Set());
  const [isAnonymous, setIsAnonymous] = useState(
    initialBallot?.isAnonymous ?? false,
  );
  const [isSaving, setIsSaving] = useState(false);
  // Không phải độc giả: khách (mời đăng nhập) hoặc quản trị/NXB chỉ xem
  const isGuest = !isReader;
  const isStaff = !isReader && getRole() !== null;

  const setAnswer = (questionId: string, value: string) => {
    setAnswers((current) => ({ ...current, [questionId]: value }));
    setMissing((current) => {
      if (!current.has(questionId)) return current;
      const nextSet = new Set(current);
      nextSet.delete(questionId);
      return nextSet;
    });
    setStale((current) => {
      if (!current.has(questionId)) return current;
      const nextSet = new Set(current);
      nextSet.delete(questionId);
      return nextSet;
    });
  };

  // Khảo sát vừa được sửa (6008): lấy câu hỏi mới, giữ những gì đã nhập còn khớp
  const refreshQuestions = () => {
    fetchReaderSurvey(survey.id)
      .then((fresh) => {
        if (fresh.state !== "running" || !fresh.questions) {
          onReload();
          return;
        }
        const kept = fromBallot(fresh.questions, answers);
        setQuestions(fresh.questions);
        setAnswers(kept.answers);
        setStale(kept.stale);
        setMissing(new Set());
      })
      .catch(() => onReload());
  };

  const submit = () => {
    const empty = questions
      .filter((question) => !(answers[question.id] ?? "").trim())
      .map((question) => question.id);

    if (empty.length > 0) {
      setMissing(new Set(empty));
      document
        .getElementById(`cau-hoi-${empty[0]}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setIsSaving(true);
    saveBallot(
      survey.id,
      {
        isAnonymous,
        answers: questions.map((question) => ({
          questionId: question.id,
          answer: answers[question.id].trim(),
        })),
      },
      ballot !== null,
    )
      .then(() =>
        navigate({
          to: "/surveys/$surveyId/sent",
          params: { surveyId: survey.id },
        }),
      )
      .catch((error: unknown) => {
        // Lỗi hệ thống đã có toast (api.ts)
        if (!(error instanceof ApiError) || isSystemError(error.status)) return;

        switch (error.code) {
          case READER_SURVEY_ERROR_CODES.SURVEY_ENDED:
            toast.error(error.message);
            onReload();
            return;
          case READER_SURVEY_ERROR_CODES.SURVEY_ALREADY_ANSWERED:
            // Đã gửi ở tab khác: chuyển sang sửa phiếu, giữ những gì đang nhập
            toast.error(
              `${error.message}. Bấm "Cập nhật phiếu" để lưu thay đổi.`,
            );
            fetchMyBallot(survey.id)
              .then(setBallot)
              .catch(() => undefined);
            return;
          case READER_SURVEY_ERROR_CODES.SURVEY_ANSWERS_OUTDATED:
            toast.warning(error.message);
            refreshQuestions();
            return;
        }

        if (error.status === 404) {
          // Sửa phiếu mà phiếu không còn (câu hỏi đã bị xóa hết): gửi như phiếu mới
          if (ballot !== null) {
            setBallot(null);
            toast.error('Phiếu cũ của bạn không còn, hãy bấm "Gửi phiếu" lại');
          } else {
            onReload();
          }
          return;
        }

        toast.error(error.message);
      })
      .finally(() => setIsSaving(false));
  };

  return (
    <div className={cn(SURVEY_PAGE_CLASS, "pb-4")}>
      <SurveyBreadcrumb title={survey.title} />
      <SurveyInfoCard survey={survey} />

      {ballot && (
        <div className="flex items-start gap-3 rounded-2xl bg-[#00b894]/12 px-4.5 py-4 text-[#0b6b3a] md:px-6">
          <CircleCheck className="mt-0.5 size-5 shrink-0" />
          <div className="flex flex-col gap-0.5">
            <p className="text-[15px] font-bold md:text-[17px]">
              Bạn đã gửi phiếu lúc {formatDateTime(ballot.submittedAt)}
              {ballot.isAnonymous && " · Ẩn danh"}
            </p>
            <p className="text-sm font-medium md:text-[15px]">
              Bạn có thể sửa câu trả lời tới khi khảo sát kết thúc.
            </p>
          </div>
        </div>
      )}

      {questions.map((question, index) => (
        <QuestionCard
          key={question.id}
          number={index + 1}
          question={question}
          value={answers[question.id] ?? ""}
          onChange={(value) => setAnswer(question.id, value)}
          isMissing={missing.has(question.id)}
          isStale={stale.has(question.id)}
          disabled={isGuest || isSaving}
        />
      ))}

      {isStaff ? (
        <p className="rounded-2xl bg-primary/10 px-4.5 py-4 text-base font-bold md:rounded-[20px] md:px-8 md:py-5.5 md:text-lg">
          Chỉ độc giả mới trả lời được khảo sát.
        </p>
      ) : isGuest ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-primary/10 px-4.5 py-4 md:flex-row md:items-center md:justify-between md:rounded-[20px] md:px-8 md:py-5.5">
          <p className="text-base font-bold md:text-lg">
            Đăng nhập để tham gia khảo sát này.
          </p>
          <Button
            asChild
            className="h-11 rounded-[10px] px-8 text-base font-bold md:h-12 md:text-lg"
          >
            <Link to="/login">Đăng nhập</Link>
          </Button>
        </div>
      ) : (
        <>
          <label
            className={cn(
              "flex cursor-pointer flex-col gap-1.5 md:px-6.5 md:py-5.5",
              CARD_CLASS,
            )}
          >
            <span className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={isAnonymous}
                onChange={(event) => setIsAnonymous(event.target.checked)}
                disabled={isSaving}
                className="size-5 shrink-0 accent-primary"
              />
              <span className="text-base font-bold md:text-lg">
                Trả lời ẩn danh
              </span>
            </span>
            <span className="text-sm font-medium text-foreground/60 md:text-[15px]">
              Nhà xuất bản sẽ không thấy tên và ảnh đại diện của bạn trong phiếu
              này.
            </span>
          </label>
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={submit}
              disabled={isSaving}
              className="h-12 w-full rounded-[10px] px-8 text-base font-bold md:w-auto md:text-lg"
            >
              {isSaving ? "Đang gửi…" : ballot ? "Cập nhật phiếu" : "Gửi phiếu"}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function QuestionCard({
  number,
  question,
  value,
  onChange,
  isMissing,
  isStale,
  disabled,
}: {
  number: number;
  question: ReaderSurveyQuestion;
  value: string;
  onChange: (value: string) => void;
  isMissing: boolean;
  isStale: boolean;
  disabled: boolean;
}) {
  const inputId = `cau-tra-loi-${question.id}`;

  return (
    <section
      id={`cau-hoi-${question.id}`}
      className={cn(
        "flex flex-col gap-3 border-2 border-transparent md:gap-3.5 md:px-7.5 md:py-7",
        CARD_CLASS,
        isMissing && "border-[#ff6d6d]",
        !isMissing && isStale && "border-[#f2a600]",
      )}
    >
      <h2 className="text-base font-bold wrap-anywhere md:text-xl">
        {number}. {question.question}
      </h2>

      {question.questionType === "multiple_choice" ? (
        <div role="radiogroup" className="flex flex-col gap-2.5 md:gap-3">
          {(question.options ?? []).map((option) => (
            <label
              key={option}
              className={cn(
                "flex items-start gap-3 text-[15px] md:text-[17px]",
                disabled ? "cursor-default" : "cursor-pointer",
              )}
            >
              <input
                type="radio"
                name={`cau-${question.id}`}
                checked={value === option}
                onChange={() => onChange(option)}
                disabled={disabled}
                className="mt-0.5 size-5 shrink-0 accent-primary"
              />
              <span
                className={cn(
                  "wrap-anywhere",
                  value === option ? "font-bold" : "font-medium",
                  disabled && value !== option && "text-foreground/45",
                )}
              >
                {option}
              </span>
            </label>
          ))}
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <textarea
            id={inputId}
            aria-label={question.question}
            rows={4}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            maxLength={PARAGRAPH_MAX}
            disabled={disabled}
            placeholder="Câu trả lời của bạn"
            className={cn(
              "w-full resize-y rounded-xl border-[1.5px] border-foreground/35 bg-white px-4 py-3 text-[15px] font-medium outline-none placeholder:text-foreground/40 focus:border-primary disabled:bg-[#f5f4f0] md:px-4.5 md:py-3.5 md:text-[17px]",
              isMissing && "border-[#ff6d6d]",
            )}
          />
          {!disabled && (
            <p className="self-end text-[13px] font-semibold text-foreground/60 md:text-sm">
              {formatNumber(value.length)} / {formatNumber(PARAGRAPH_MAX)}
            </p>
          )}
        </div>
      )}

      {isMissing && (
        <p
          role="alert"
          className="text-sm font-semibold text-[#ff6d6d] md:text-[15px]"
        >
          Vui lòng trả lời câu này
        </p>
      )}
      {!isMissing && isStale && (
        <p className="text-sm font-semibold text-[#b77a00] md:text-[15px]">
          Lựa chọn trước của bạn đã bị thay đổi, hãy chọn lại.
        </p>
      )}
    </section>
  );
}
