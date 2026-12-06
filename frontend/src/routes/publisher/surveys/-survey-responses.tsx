import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { formatDateTime } from "@/lib/moderators";
import { formatNumber } from "@/lib/plans";
import type { SurveyQuestion, SurveyResponseAt } from "@/lib/surveys";
import { cn } from "@/lib/utils";

const NAV_BUTTON =
  "flex size-11 items-center justify-center rounded-[10px] bg-white hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-40";

/** Câu trắc nghiệm: các lựa chọn hiện tại, tô lựa chọn đã chọn; chữ cũ thì ghi rõ */
function ChoiceAnswer({
  options,
  answer,
}: {
  options: string[];
  answer: string;
}) {
  const isOld = !options.includes(answer);

  return (
    <div className="flex flex-col gap-2">
      {isOld && (
        <p className="flex flex-wrap items-center gap-2.5">
          <span className="text-[17px] font-bold wrap-anywhere">{answer}</span>
          <span className="rounded-full bg-foreground/8 px-2.5 py-0.5 text-[13px] font-bold text-foreground/70">
            Lựa chọn này đã bị sửa hoặc xóa
          </span>
        </p>
      )}
      {options.map((option) => {
        const chosen = option === answer;

        return (
          <p key={option} className="flex items-start gap-2.5">
            <span
              className={cn(
                "mt-1 flex size-4.5 shrink-0 items-center justify-center rounded-full border-2",
                chosen ? "border-primary" : "border-foreground/35",
              )}
            >
              {chosen && <span className="size-2 rounded-full bg-primary" />}
            </span>
            <span
              className={cn(
                "text-[17px] wrap-anywhere",
                chosen ? "font-bold" : "font-medium text-foreground/70",
              )}
            >
              {option}
            </span>
          </p>
        );
      })}
    </div>
  );
}

/**
 * Figma "NXB / Khảo sát / Kết quả – Cá nhân" (+ ẩn danh): phiếu thứ `position` (từ 1),
 * cũ trước. Ô số phiếu gõ được để nhảy; mỗi lần đổi phiếu gọi lại API với offset.
 */
export function SurveyResponses({
  surveyId,
  questions,
  position,
  onPositionChange,
}: {
  surveyId: string;
  questions: SurveyQuestion[];
  position: number;
  onPositionChange: (position: number) => void;
}) {
  const [data, setData] = useState<SurveyResponseAt | null>();
  // Chữ đang gõ trong ô số phiếu, gắn với phiếu lúc gõ: đổi phiếu thì ô hiện số mới
  const [draft, setDraft] = useState({ position, value: String(position) });
  const input = draft.position === position ? draft.value : String(position);
  const setInput = (value: string) => setDraft({ position, value });
  const [loadedFor, setLoadedFor] = useState<number>();

  useEffect(() => {
    api<SurveyResponseAt>(
      `/publisher/surveys/${surveyId}/answers?offset=${position - 1}`,
      { auth: true },
    )
      .then((result) => {
        setData(result);
        setLoadedFor(position);
      })
      .catch(() => setData(null));
  }, [surveyId, position]);

  const total = data?.total ?? 0;
  const go = (next: number) => {
    if (next >= 1 && next <= total && next !== position) onPositionChange(next);
  };
  const jump = () => {
    const value = Number(input);
    if (Number.isInteger(value) && value >= 1 && value <= total) {
      go(value);
    } else {
      setInput(String(position));
    }
  };

  // Phiếu thứ n vượt quá tổng (vừa xóa bớt, sửa tay URL): về phiếu cuối
  useEffect(() => {
    if (data && data.total > 0 && !data.response && position > data.total) {
      onPositionChange(data.total);
    }
  }, [data, position, onPositionChange]);

  if (data === undefined) {
    return (
      <p className="text-lg font-medium text-foreground/50">Đang tải...</p>
    );
  }
  if (data === null) {
    return (
      <p className="text-lg font-medium text-foreground/50">
        Không tải được phiếu trả lời.
      </p>
    );
  }
  if (data.total === 0) {
    return (
      <p className="rounded-[20px] bg-white px-8 py-7 text-lg font-medium text-foreground/50">
        Chưa có phiếu trả lời nào.
      </p>
    );
  }

  const response = data.response;
  const optionsOf = new Map(
    questions.map((question) => [question.id, question.options ?? []]),
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3.5">
        <button
          type="button"
          aria-label="Phiếu trước"
          disabled={position <= 1}
          onClick={() => go(position - 1)}
          className={NAV_BUTTON}
        >
          <ChevronLeft className="size-5" />
        </button>
        <label className="flex items-center gap-3.5 text-lg font-semibold">
          Phiếu
          <input
            inputMode="numeric"
            value={input}
            onChange={(event) =>
              setInput(event.target.value.replace(/\D/g, "").slice(0, 9))
            }
            onBlur={jump}
            onKeyDown={(event) => {
              if (event.key === "Enter") jump();
            }}
            aria-label="Số phiếu"
            className="h-11 w-20 rounded-[10px] border-2 border-foreground bg-white text-center text-lg font-bold outline-none focus:border-primary"
          />
        </label>
        <span className="text-lg font-semibold text-foreground/60">
          / {formatNumber(total)}
        </span>
        <button
          type="button"
          aria-label="Phiếu sau"
          disabled={position >= total}
          onClick={() => go(position + 1)}
          className={NAV_BUTTON}
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {response && (
        <article
          className={cn(
            "overflow-hidden rounded-[20px] bg-white transition-opacity",
            loadedFor !== position && "opacity-60",
          )}
        >
          <header className="flex flex-wrap items-center gap-3.5 border-b border-foreground/8 px-5 py-5 sm:px-8">
            {response.user ? (
              <span className="flex min-w-0 items-center gap-3.5">
                <Avatar
                  src={imageUrl(response.user.avatarPublicId, "logoSmall")}
                  size={48}
                />
                <span className="truncate text-[19px] font-bold">
                  {response.user.name}
                </span>
              </span>
            ) : (
              <span className="flex items-center gap-3.5">
                <Avatar size={48} />
                <span className="text-[19px] font-bold">Ẩn danh</span>
              </span>
            )}
            <span className="flex-1" />
            <span className="text-base font-semibold text-foreground/55">
              Gửi lúc {formatDateTime(response.submittedAt)}
            </span>
          </header>
          <div className="flex flex-col gap-6.5 px-5 py-7 sm:px-8">
            {response.answers.map((item) => (
              <section key={item.questionId} className="flex flex-col gap-2.5">
                <h3 className="text-lg font-bold wrap-anywhere">
                  {item.question}
                </h3>
                {item.answer === undefined ? (
                  <p className="text-[17px] font-medium text-foreground/50">
                    Chưa trả lời (câu này được thêm sau khi độc giả gửi phiếu)
                  </p>
                ) : item.questionType === "multiple_choice" ? (
                  <ChoiceAnswer
                    options={optionsOf.get(item.questionId) ?? []}
                    answer={item.answer}
                  />
                ) : (
                  <p className="rounded-xl bg-foreground/4 px-4.5 py-3 text-[17px] font-medium whitespace-pre-line wrap-anywhere">
                    {item.answer}
                  </p>
                )}
              </section>
            ))}
          </div>
        </article>
      )}
    </div>
  );
}
