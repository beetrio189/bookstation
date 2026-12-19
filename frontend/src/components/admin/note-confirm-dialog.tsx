import { useId, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { ERROR_CODES } from "@/lib/publishers";

const NOT_FOUND_STATUS = 404;
const SERVICE_UNAVAILABLE_STATUS = 503;
const NOTE_MAX_LENGTH = 1000;

// Phân loại khi KDV xóa đánh giá có lời bình: OFFENSIVE/HATE được lưu làm dữ liệu dạy lại model
export type ReviewDeletionLabel = "offensive" | "hate" | "other";

const REVIEW_DELETION_LABELS: { value: ReviewDeletionLabel; label: string }[] = [
  { value: "offensive", label: "Phản cảm (OFFENSIVE)" },
  { value: "hate", label: "Thù ghét (HATE)" },
  { value: "other", label: "Lý do khác" },
];

/**
 * Hộp thoại xác nhận có ô "Lý do" (mặc định bắt buộc) (Figma "NXB / Xác nhận …", "BTV / Xác nhận …").
 * `submit` gọi API với `silent: true`; lỗi được xử lý ở đây:
 * - 404: đối tượng đã bị xóa trong lúc xem → `onGone`
 * - 503 (chưa đẩy được email): báo ngay trong hộp, bấm Thử lại
 * - lỗi nghiệp vụ (4xx, kể cả 429 quá số lần đặt lại mật khẩu 3003): hiện trong hộp
 * - lỗi hệ thống khác (mất mạng, 5xx, 429 do rate limit chung): toast
 */
export function NoteConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  placeholder,
  confirmLabel,
  kind = "primary",
  noteOptional = false,
  classify = false,
  submit,
  onDone,
  onGone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: ReactNode;
  placeholder: string;
  confirmLabel: string;
  kind?: "primary" | "danger";
  // Lý do không bắt buộc (Figma "Thể loại / Xác nhận xóa")
  noteOptional?: boolean;
  // Bắt chọn phân loại trước khi xác nhận (Figma "Đánh giá / Xóa đánh giá kèm phân loại")
  classify?: boolean;
  submit: (note: string, label?: ReviewDeletionLabel) => Promise<unknown>;
  onDone: () => void;
  onGone: () => void;
}) {
  const id = useId();
  const [note, setNote] = useState("");
  const [label, setLabel] = useState<ReviewDeletionLabel>();
  const [noteError, setNoteError] = useState<string>();
  const [error, setError] = useState<{ message: string; retry: boolean }>();
  const [isPending, setIsPending] = useState(false);

  // Mở lại thì luôn bắt đầu với ô trống
  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setNote("");
      setLabel(undefined);
      setNoteError(undefined);
      setError(undefined);
    }
    onOpenChange(next);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = note.trim();

    if (!trimmed && !noteOptional) {
      setNoteError("Vui lòng nhập lý do");
      return;
    }

    setIsPending(true);
    setNoteError(undefined);
    setError(undefined);

    try {
      await submit(trimmed, label);
      handleOpenChange(false);
      onDone();
    } catch (cause) {
      if (!(cause instanceof ApiError)) {
        throw cause;
      }

      if (cause.status === NOT_FOUND_STATUS) {
        handleOpenChange(false);
        onGone();
      } else if (cause.status === SERVICE_UNAVAILABLE_STATUS) {
        // Mật khẩu cũ đã bị hủy, chỉ chưa đẩy được email: bấm lại là được
        setError({ message: "Chưa gửi được email, vui lòng thử lại.", retry: true });
      } else if (cause.code !== ERROR_CODES.PASSWORD_RESET_LIMIT && isSystemError(cause.status)) {
        toast.error(cause.message, { id: "system-error" });
      } else {
        setError({ message: cause.message, retry: false });
      }
    } finally {
      setIsPending(false);
    }
  };

  // Quá số lần trong ngày: không bấm lại được nữa
  const isBlocked = error !== undefined && !error.retry;

  return (
    <AppDialog
      open={open}
      onOpenChange={handleOpenChange}
      width={600}
      title={title}
      description={description}
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        {classify && (
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-3 text-lg/[1.3] font-bold">Phân loại</legend>
            <div role="radiogroup" className="flex flex-col gap-2.5">
              {REVIEW_DELETION_LABELS.map((option) => (
                <label
                  key={option.value}
                  className="flex cursor-pointer items-center gap-2.5 text-[17px]"
                >
                  <input
                    type="radio"
                    name={`${id}-label`}
                    value={option.value}
                    checked={label === option.value}
                    onChange={() => {
                      setLabel(option.value);
                      setError(undefined);
                    }}
                    className="size-4.5 shrink-0 accent-primary"
                  />
                  <span
                    className={
                      label === option.value
                        ? "font-bold"
                        : "font-medium text-foreground/70"
                    }
                  >
                    {option.label}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <BoxedTextarea
          id={`${id}-note`}
          label={noteOptional ? "Lý do (không bắt buộc)" : "Lý do"}
          placeholder={placeholder}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={(event) => {
            setNote(event.target.value);
            setNoteError(undefined);
          }}
          error={noteError}
        />
        {error && (
          <p role="alert" className="-mt-2 text-base font-semibold text-[#ff6d6d]">
            {error.message}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            onClick={() => handleOpenChange(false)}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={isPending || isBlocked || (classify && !label)}
            className={actionButton(kind)}
          >
            {error?.retry ? "Thử lại" : confirmLabel}
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
