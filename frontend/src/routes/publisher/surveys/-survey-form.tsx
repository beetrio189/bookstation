import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedSelect } from "@/components/boxed-select";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { WarningBox } from "@/components/publisher/warning-box";
import { Button } from "@/components/ui/button";
import { api, ApiError, isSystemError } from "@/lib/api";
import { NOTE_MAX_LENGTH } from "@/lib/books";
import { normalizeGenreName as normalizeText } from "@/lib/genres";
import { formatNumber } from "@/lib/plans";
import {
  START_GRACE_MS,
  toVietnamInputs,
  toVietnamIso,
} from "@/lib/subscriptions";
import {
  OPTION_MAX_LENGTH,
  OPTIONS_MAX,
  OPTIONS_MIN,
  PARAGRAPH_ANSWER_MAX_LENGTH,
  QUESTION_MAX_LENGTH,
  QUESTION_TYPES,
  QUESTIONS_MAX,
  SURVEY_DESCRIPTION_MAX_LENGTH,
  SURVEY_ERROR_CODES,
  SURVEY_TITLE_MAX_LENGTH,
  type PublisherSurveyDetail,
  type QuestionResults,
  type QuestionType,
} from "@/lib/surveys";
import { cn } from "@/lib/utils";
import { DeleteSurveyDialog } from "./-delete-survey-dialog";
import { HiddenBadge } from "./-survey-state";
import { SurveyVisibilityDialog } from "./-survey-visibility-dialog";

const NOT_FOUND_STATUS = 404;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface OptionRow {
  key: number;
  text: string;
}

interface QuestionRow {
  key: number;
  // Câu đã lưu; câu mới thêm thì không có
  id?: string;
  question: string;
  questionType: QuestionType;
  // Đổi sang tự luận vẫn giữ lựa chọn, đổi lại trắc nghiệm thì còn nguyên
  options: OptionRow[];
}

// key ổn định cho câu hỏi / lựa chọn (thêm, bỏ, đổi chỗ giữa danh sách)
let nextKey = 0;
const newOption = (text = ""): OptionRow => ({ key: nextKey++, text });
const newQuestion = (
  question: Partial<Omit<QuestionRow, "key" | "options">> & {
    options?: string[];
  } = {},
): QuestionRow => ({
  key: nextKey++,
  id: question.id,
  question: question.question ?? "",
  questionType: question.questionType ?? "multiple_choice",
  options: (question.options ?? ["", ""]).map(newOption),
});

interface Errors {
  title?: string;
  start?: string;
  end?: string;
  questions?: string;
  // Theo key câu hỏi / lựa chọn
  question?: Record<number, string>;
  option?: Record<number, string>;
  form?: string;
}

// Cùng kiểu so trùng với BE: "Có" và "có" là trùng
const sameOption = (text: string) =>
  normalizeText(text).toLocaleLowerCase("vi");

/**
 * Figma "NXB / Khảo sát / Tạo" và "Sửa (đang chạy, đã có câu trả lời)" (+ xác nhận xóa câu hỏi).
 * Không có `survey` là tạo (POST); có là sửa (PUT gửi đủ, câu cũ kèm id). Thời gian theo
 * trạng thái lúc mở form: đang chạy khóa ô bắt đầu, đã kết thúc khóa cả hai (BE cũng bỏ qua).
 */
export function SurveyForm({ survey }: { survey?: PublisherSurveyDetail }) {
  const id = useId();
  const navigate = useNavigate();
  const state = survey?.state ?? "upcoming";
  const startLocked = state !== "upcoming";
  const endLocked = state === "ended";

  const [title, setTitle] = useState(survey?.title ?? "");
  const [description, setDescription] = useState(survey?.description ?? "");
  const [start, setStart] = useState(() =>
    toVietnamInputs(survey?.startsAt ?? new Date()),
  );
  const [end, setEnd] = useState(() =>
    toVietnamInputs(survey?.endsAt ?? new Date(Date.now() + WEEK_MS)),
  );
  const [questions, setQuestions] = useState<QuestionRow[]>(() =>
    survey ? survey.questions.map(newQuestion) : [newQuestion()],
  );
  const [note, setNote] = useState("");
  const [status, setStatus] = useState(survey?.status ?? "active");
  const [isPending, setIsPending] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  // Câu đang chờ xác nhận xóa (đã có câu trả lời)
  const [removing, setRemoving] = useState<QuestionRow | null>(null);
  // Số câu trả lời của từng câu đã lưu (chỉ tải khi khảo sát đã có người trả lời)
  const [answered, setAnswered] = useState<Record<string, number>>({});
  const [errors, setErrors] = useState<Errors>({});

  useEffect(() => {
    if (!survey || survey.answerCount === 0) {
      return;
    }

    void Promise.all(
      survey.questions.map((question) =>
        api<QuestionResults>(
          `/publisher/surveys/${survey.id}/questions/${question.id}/results`,
          { auth: true, silent: true },
        )
          .then((result) => [question.id, result.answeredCount] as const)
          .catch(() => [question.id, 0] as const),
      ),
    ).then((pairs) => setAnswered(Object.fromEntries(pairs)));
  }, [survey]);

  const clear = (field: keyof Errors) =>
    setErrors((prev) => ({ ...prev, [field]: undefined, form: undefined }));

  const goTo = (surveyId?: string) =>
    void navigate(
      surveyId
        ? { to: "/publisher/surveys/$surveyId", params: { surveyId } }
        : { to: "/publisher/surveys" },
    );

  const handleGone = () => {
    toast.error("Khảo sát này không còn tồn tại");
    goTo();
  };

  const updateQuestion = (key: number, change: Partial<QuestionRow>) => {
    setQuestions((rows) =>
      rows.map((row) => (row.key === key ? { ...row, ...change } : row)),
    );
    setErrors((prev) => ({
      ...prev,
      form: undefined,
      questions: undefined,
      question: { ...prev.question, [key]: "" },
    }));
  };

  const updateOption = (
    question: QuestionRow,
    optionKey: number,
    text: string,
  ) => {
    updateQuestion(question.key, {
      options: question.options.map((option) =>
        option.key === optionKey ? { ...option, text } : option,
      ),
    });
    setErrors((prev) => ({
      ...prev,
      option: { ...prev.option, [optionKey]: "" },
    }));
  };

  const move = (index: number, step: -1 | 1) =>
    setQuestions((rows) => {
      const next = [...rows];
      [next[index], next[index + step]] = [next[index + step], next[index]];
      return next;
    });

  const removeQuestion = (key: number) => {
    setQuestions((rows) => rows.filter((row) => row.key !== key));
    clear("questions");
  };

  const askRemove = (question: QuestionRow) => {
    if (question.id && (answered[question.id] ?? 0) > 0) {
      setRemoving(question);
    } else {
      removeQuestion(question.key);
    }
  };

  const startsAt = toVietnamIso(start.date, start.time);
  const endsAt = toVietnamIso(end.date, end.time);

  const validate = (): Errors => {
    const found: Errors = {};
    const questionErrors: Record<number, string> = {};
    const optionErrors: Record<number, string> = {};

    if (!normalizeText(title)) found.title = "Tiêu đề không được để trống";
    if (!start.date || !start.time) {
      found.start = "Vui lòng chọn ngày và giờ bắt đầu";
    } else if (
      !startLocked &&
      new Date(startsAt).getTime() < Date.now() - START_GRACE_MS
    ) {
      found.start = "Thời điểm bắt đầu không được ở quá khứ";
    }
    if (!end.date || !end.time) {
      found.end = "Vui lòng chọn ngày và giờ kết thúc";
    } else if (
      state === "running" &&
      new Date(endsAt).getTime() < Date.now() - START_GRACE_MS
    ) {
      found.end = "Thời điểm kết thúc không được ở quá khứ";
    } else if (!found.start && new Date(endsAt) <= new Date(startsAt)) {
      found.end = "Thời điểm kết thúc phải sau thời điểm bắt đầu";
    }
    if (questions.length === 0)
      found.questions = "Khảo sát cần ít nhất 1 câu hỏi";

    for (const row of questions) {
      if (!normalizeText(row.question)) {
        questionErrors[row.key] = "Câu hỏi không được để trống";
      }
      if (row.questionType !== "multiple_choice") continue;

      const seen = new Set<string>();
      for (const option of row.options) {
        const value = sameOption(option.text);
        if (!value) {
          optionErrors[option.key] = "Lựa chọn không được để trống";
        } else if (seen.has(value)) {
          optionErrors[option.key] = "Lựa chọn bị trùng";
        }
        seen.add(value);
      }
    }
    if (Object.keys(questionErrors).length > 0) found.question = questionErrors;
    if (Object.keys(optionErrors).length > 0) found.option = optionErrors;

    return found;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate();

    setErrors(found);
    if (Object.values(found).some(Boolean)) {
      return;
    }

    const trimmedDescription = description.trim();
    const trimmedNote = note.trim();
    const body = {
      title: normalizeText(title),
      startsAt,
      endsAt,
      questions: questions.map((row) => ({
        ...(row.id && { id: row.id }),
        question: normalizeText(row.question),
        questionType: row.questionType,
        ...(row.questionType === "multiple_choice" && {
          options: row.options.map((option) => normalizeText(option.text)),
        }),
      })),
      ...(trimmedDescription && { description: trimmedDescription }),
      ...(trimmedNote && { note: trimmedNote }),
    };

    setIsPending(true);

    try {
      if (survey) {
        await api(`/publisher/surveys/${survey.id}`, {
          method: "PUT",
          auth: true,
          body,
        });
        toast.success(`Đã lưu khảo sát "${body.title}"`);
        goTo(survey.id);
      } else {
        const created = await api<{ id: string }>("/publisher/surveys", {
          method: "POST",
          auth: true,
          body,
        });
        toast.success(`Đã tạo khảo sát "${body.title}"`);
        goTo(created.id);
      }
    } catch (cause) {
      if (!(cause instanceof ApiError)) {
        throw cause;
      }
      // Lỗi hệ thống: api() đã hiện toast
      if (isSystemError(cause.status)) {
        return;
      }
      if (survey && cause.status === NOT_FOUND_STATUS) {
        handleGone();
      } else if (cause.code === SURVEY_ERROR_CODES.START_IN_PAST) {
        setErrors({ start: cause.message });
      } else if (
        cause.code === SURVEY_ERROR_CODES.END_BEFORE_START ||
        cause.code === SURVEY_ERROR_CODES.END_IN_PAST
      ) {
        setErrors({ end: cause.message });
      } else {
        setErrors({ form: cause.message });
      }
    } finally {
      setIsPending(false);
    }
  };

  const timeHint =
    state === "running"
      ? "Khảo sát đang chạy nên không đổi được thời điểm bắt đầu. Có thể kết thúc sớm hơn, nhưng không trước thời điểm hiện tại."
      : state === "ended"
        ? "Khảo sát đã kết thúc nên không đổi được thời gian, chỉ sửa được nội dung."
        : "Thời điểm bắt đầu không được ở quá khứ. Khảo sát chỉ hiện với độc giả trong khoảng thời gian này.";

  return (
    <>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 sm:mt-7">
        <div className="flex flex-col gap-2">
          <Link
            to="/publisher/surveys"
            className="flex items-center gap-2 text-base font-semibold text-foreground/70 hover:text-foreground"
          >
            <ArrowLeft className="size-4.5" />
            Quay lại danh sách
          </Link>
          <div className="flex items-center gap-4">
            <h1 className="text-[28px] font-bold sm:text-[32px]">
              {survey ? "Sửa khảo sát" : "Tạo khảo sát"}
            </h1>
            {status === "hidden" && <HiddenBadge />}
          </div>
        </div>
        {survey && (
          <div className="flex flex-wrap gap-3.5">
            <Button
              type="button"
              className={actionButton("secondary")}
              onClick={() => setIsToggling(true)}
            >
              {status === "hidden" ? <Eye /> : <EyeOff />}
              {status === "hidden" ? "Hiện lại" : "Ẩn khảo sát"}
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

      {survey && survey.answerCount > 0 && (
        <div className="mt-6">
          <WarningBox>
            Khảo sát đã có {formatNumber(survey.answerCount)} người trả lời. Sửa
            hoặc xóa câu hỏi có thể làm sai kết quả cũ; xóa câu hỏi sẽ xóa luôn
            các câu trả lời của câu đó.
          </WarningBox>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-6 flex flex-col gap-6 rounded-[20px] bg-white p-5 sm:mt-8 sm:p-8"
      >
        <BoxedInput
          id={`${id}-title`}
          label="Tiêu đề"
          placeholder="VD: Bạn muốn đọc gì năm 2027?"
          maxLength={SURVEY_TITLE_MAX_LENGTH}
          value={title}
          onChange={(event) => {
            setTitle(event.target.value);
            clear("title");
          }}
          error={errors.title}
        />

        <div className="flex flex-col gap-1.5">
          <BoxedTextarea
            id={`${id}-description`}
            label="Mô tả (không bắt buộc)"
            placeholder="Mục đích của khảo sát, độc giả cần biết gì trước khi trả lời..."
            rows={3}
            maxLength={SURVEY_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              clear("form");
            }}
          />
          <p className="text-right text-sm font-semibold text-foreground/55">
            {formatNumber(description.length)} /{" "}
            {formatNumber(SURVEY_DESCRIPTION_MAX_LENGTH)}
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,240px)_minmax(0,160px)_minmax(0,240px)_minmax(0,160px)]">
            <BoxedInput
              id={`${id}-start-date`}
              label="Ngày bắt đầu"
              type="date"
              disabled={startLocked}
              value={start.date}
              onChange={(event) => {
                setStart((prev) => ({ ...prev, date: event.target.value }));
                clear("start");
              }}
              aria-invalid={errors.start ? true : undefined}
            />
            <BoxedInput
              id={`${id}-start-time`}
              label="Giờ bắt đầu"
              type="time"
              disabled={startLocked}
              value={start.time}
              onChange={(event) => {
                setStart((prev) => ({ ...prev, time: event.target.value }));
                clear("start");
              }}
            />
            <BoxedInput
              id={`${id}-end-date`}
              label="Ngày kết thúc"
              type="date"
              disabled={endLocked}
              value={end.date}
              onChange={(event) => {
                setEnd((prev) => ({ ...prev, date: event.target.value }));
                clear("end");
              }}
            />
            <BoxedInput
              id={`${id}-end-time`}
              label="Giờ kết thúc"
              type="time"
              disabled={endLocked}
              value={end.time}
              onChange={(event) => {
                setEnd((prev) => ({ ...prev, time: event.target.value }));
                clear("end");
              }}
            />
          </div>
          {[errors.start, errors.end].filter(Boolean).map((message) => (
            <p
              key={message}
              role="alert"
              className="text-[15px] font-semibold text-[#ff6d6d]"
            >
              {message}
            </p>
          ))}
          <p className="text-[15px] font-semibold text-foreground/55">
            {timeHint}
          </p>
        </div>

        <fieldset className="flex flex-col gap-4">
          <legend className="contents">
            <span className="text-lg/[1.3] font-bold">Câu hỏi</span>
          </legend>
          <p
            className={cn(
              "-mt-4 text-[15px] font-semibold",
              errors.questions ? "text-[#ff6d6d]" : "text-foreground/55",
            )}
          >
            {errors.questions ??
              `${questions.length} / ${QUESTIONS_MAX} câu · câu trắc nghiệm có ${OPTIONS_MIN}–${OPTIONS_MAX} lựa chọn`}
          </p>

          {questions.map((row, index) => {
            const count = row.id ? answered[row.id] : undefined;

            return (
              <div
                key={row.key}
                className="flex flex-col gap-3.5 rounded-[20px] border-2 border-foreground/12 bg-foreground/3 px-4 py-5 sm:px-6"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-lg font-bold">Câu {index + 1}</span>
                  {count !== undefined && (
                    <span className="text-[15px] font-semibold text-foreground/55">
                      {formatNumber(count)} câu trả lời
                    </span>
                  )}
                  <span className="flex-1" />
                  <div className="w-52">
                    <BoxedSelect
                      id={`${id}-type-${row.key}`}
                      label="Loại câu hỏi"
                      value={row.questionType}
                      onChange={(event) =>
                        updateQuestion(row.key, {
                          questionType: event.target.value as QuestionType,
                        })
                      }
                    >
                      {QUESTION_TYPES.map((type) => (
                        <option key={type.value} value={type.value}>
                          {type.label}
                        </option>
                      ))}
                    </BoxedSelect>
                  </div>
                  <button
                    type="button"
                    aria-label={`Đưa câu ${index + 1} lên`}
                    disabled={index === 0}
                    onClick={() => move(index, -1)}
                    className="flex size-11 items-center justify-center rounded-[10px] border-2 border-foreground/20 hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowUp className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Đưa câu ${index + 1} xuống`}
                    disabled={index === questions.length - 1}
                    onClick={() => move(index, 1)}
                    className="flex size-11 items-center justify-center rounded-[10px] border-2 border-foreground/20 hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <ArrowDown className="size-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Xóa câu ${index + 1}`}
                    disabled={questions.length === 1}
                    onClick={() => askRemove(row)}
                    className="flex size-11 items-center justify-center rounded-[10px] border-2 border-[#ff6d6d]/50 text-[#ff6d6d] hover:bg-[#ff6d6d]/8 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <Trash2 className="size-5" />
                  </button>
                </div>

                <BoxedInput
                  id={`${id}-question-${row.key}`}
                  label="Câu hỏi"
                  placeholder="VD: Bạn thích đọc thể loại nào nhất?"
                  maxLength={QUESTION_MAX_LENGTH}
                  value={row.question}
                  onChange={(event) =>
                    updateQuestion(row.key, { question: event.target.value })
                  }
                  error={errors.question?.[row.key] || undefined}
                />

                {row.questionType === "multiple_choice" ? (
                  <>
                    {row.options.map((option, optionIndex) => (
                      <div key={option.key} className="flex items-start gap-3">
                        <div className="min-w-0 flex-1">
                          <BoxedInput
                            id={`${id}-option-${option.key}`}
                            label={`Lựa chọn ${optionIndex + 1}`}
                            placeholder="VD: Trinh thám"
                            maxLength={OPTION_MAX_LENGTH}
                            value={option.text}
                            onChange={(event) =>
                              updateOption(row, option.key, event.target.value)
                            }
                            error={errors.option?.[option.key] || undefined}
                          />
                        </div>
                        <button
                          type="button"
                          aria-label={`Bỏ lựa chọn ${optionIndex + 1}`}
                          disabled={row.options.length <= OPTIONS_MIN}
                          onClick={() =>
                            updateQuestion(row.key, {
                              options: row.options.filter(
                                (item) => item.key !== option.key,
                              ),
                            })
                          }
                          className="mt-3 flex size-11 shrink-0 items-center justify-center rounded-[10px] border-2 border-foreground/20 bg-white hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-35"
                        >
                          <X className="size-5" />
                        </button>
                      </div>
                    ))}
                    {row.options.length < OPTIONS_MAX && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion(row.key, {
                            options: [...row.options, newOption()],
                          })
                        }
                        className="flex items-center gap-2 self-start text-base font-bold text-primary hover:underline"
                      >
                        <Plus className="size-4.5" strokeWidth={2.5} />
                        Thêm lựa chọn
                      </button>
                    )}
                  </>
                ) : (
                  <p className="text-[15px] font-semibold text-foreground/55">
                    Độc giả trả lời bằng đoạn văn, tối đa{" "}
                    {formatNumber(PARAGRAPH_ANSWER_MAX_LENGTH)} ký tự.
                  </p>
                )}
              </div>
            );
          })}

          {questions.length < QUESTIONS_MAX && (
            <button
              type="button"
              onClick={() => {
                setQuestions((rows) => [...rows, newQuestion()]);
                clear("questions");
              }}
              className="flex items-center gap-2 self-start text-base font-bold text-primary hover:underline"
            >
              <Plus className="size-4.5" strokeWidth={2.5} />
              Thêm câu hỏi
            </button>
          )}
        </fieldset>

        <BoxedTextarea
          id={`${id}-note`}
          label="Ghi chú (không bắt buộc)"
          placeholder="VD: Khảo sát cho ấn bản tái bản 2027"
          rows={2}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        {errors.form && (
          <p role="alert" className="text-base font-semibold text-[#ff6d6d]">
            {errors.form}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            onClick={() => goTo(survey?.id)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={isPending}
            className={actionButton("primary")}
          >
            {survey ? "Lưu" : "Tạo khảo sát"}
          </Button>
        </div>
      </form>

      {removing && (
        <AppDialog
          open
          onOpenChange={(open) => !open && setRemoving(null)}
          title={`Xóa câu ${questions.indexOf(removing) + 1}?`}
          description={`Câu này đã có ${formatNumber(
            removing.id ? (answered[removing.id] ?? 0) : 0,
          )} câu trả lời. Khi lưu khảo sát, các câu trả lời này sẽ bị xóa theo và không khôi phục được.`}
          width={560}
        >
          <div className="flex justify-end gap-3">
            <Button
              type="button"
              className={actionButton("secondary")}
              onClick={() => setRemoving(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              className={actionButton("danger")}
              onClick={() => {
                removeQuestion(removing.key);
                setRemoving(null);
              }}
            >
              Xóa câu hỏi
            </Button>
          </div>
        </AppDialog>
      )}
      {survey && isToggling && (
        <SurveyVisibilityDialog
          survey={{ id: survey.id, title: survey.title, status }}
          onClose={() => setIsToggling(false)}
          onDone={() => {
            toast.success(
              status === "hidden"
                ? `Đã hiện lại khảo sát "${survey.title}"`
                : `Đã ẩn khảo sát "${survey.title}"`,
            );
            setStatus(status === "hidden" ? "active" : "hidden");
          }}
          onGone={handleGone}
        />
      )}
      {survey && isDeleting && (
        <DeleteSurveyDialog
          survey={{ ...survey, questionCount: survey.questions.length }}
          onClose={() => setIsDeleting(false)}
          onDone={() => {
            toast.success(`Đã xóa khảo sát "${survey.title}"`);
            goTo();
          }}
          onGone={handleGone}
        />
      )}
    </>
  );
}
