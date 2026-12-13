import { Check, FileUp, X } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import {
  BANNED_WORDS_FILE_MAX_BYTES,
  createBannedWords,
  previewBannedWords,
  type BannedWordsPreview,
} from "@/lib/banned-words";
import { formatNumber } from "@/lib/plans";
import { cn } from "@/lib/utils";

const REASONS = {
  in_database: "Đã có trong danh sách",
  in_file: "Lặp lại trong file",
  too_long: "Dài quá 50 ký tự",
};

/** Từ hợp lệ thì không có lý do */
function PreviewRow({
  word,
  reason,
}: {
  word: string;
  reason?: keyof typeof REASONS;
}) {
  return (
    <tr className="border-t border-foreground/8 align-top text-base font-medium sm:text-[17px]">
      <td className="px-3 py-2.5 font-semibold sm:px-4">
        <span className="line-clamp-2 wrap-anywhere">{word}</span>
      </td>
      <td
        className={cn(
          "px-2 py-2.5 font-bold sm:px-4",
          reason ? "text-destructive" : "text-[#128045]",
        )}
      >
        <span className="flex items-center gap-1.5">
          {reason ? (
            <X className="size-4.5 shrink-0" />
          ) : (
            <Check className="size-4.5 shrink-0" />
          )}
          {reason ? "Không" : "Có"}
        </span>
      </td>
      <td className="px-3 py-2.5 sm:px-4">{reason && REASONS[reason]}</td>
    </tr>
  );
}

/**
 * Figma "Từ ngữ cấm / Tải lên": chọn file → BE đọc → bảng từ nào hợp lệ, từ nào không
 * và lý do → Lưu các từ hợp lệ.
 */
export function UploadBannedWordsDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
  onSaved: (added: number) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<
    BannedWordsPreview & { fileName: string }
  >();
  const [error, setError] = useState("");
  const [isDragging, setIsDragging] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const read = (file: File | undefined) => {
    if (!file || isBusy) return;

    setPreview(undefined);

    if (file.size > BANNED_WORDS_FILE_MAX_BYTES) {
      setError("File quá 1 MB, hãy tách thành nhiều file");
      return;
    }

    setError("");
    setIsBusy(true);

    previewBannedWords(file)
      .then((result) => setPreview({ ...result, fileName: file.name }))
      .catch((failure) => {
        // Lỗi hệ thống đã có toast
        if (failure instanceof ApiError && !isSystemError(failure.status)) {
          setError(failure.message);
        }
      })
      .finally(() => setIsBusy(false));
  };

  const save = () => {
    if (!preview) return;

    setIsBusy(true);

    createBannedWords(preview.validWords)
      .then(({ added }) => onSaved(added))
      .catch((failure) => {
        if (failure instanceof ApiError && !isSystemError(failure.status)) {
          toast.error(failure.message);
        }
        setIsBusy(false);
      });
  };

  const total = preview?.validWords.length ?? 0;

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && !isBusy && onClose()}
      title="Tải lên từ ngữ cấm"
      width={720}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx"
        className="hidden"
        onChange={(event) => {
          read(event.target.files?.[0]);
          // Sửa file rồi chọn lại đúng file đó vẫn nhận
          event.target.value = "";
        }}
      />

      {preview ? (
        <>
          <div className="flex items-center justify-between gap-4">
            <p className="min-w-0 text-[17px] font-semibold wrap-anywhere">
              {preview.fileName}
            </p>
            <button
              type="button"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
              className="shrink-0 font-bold text-primary hover:underline"
            >
              Chọn file khác
            </button>
          </div>

          <div className="flex flex-col gap-3">
            <p className="text-[17px] font-bold">
              {formatNumber(total)} từ hợp lệ
              {preview.invalidWords.length > 0 &&
                ` · ${formatNumber(preview.invalidWords.length)} từ không hợp lệ`}
            </p>
            <div className="max-h-84 overflow-y-auto rounded-[14px] border border-foreground/15">
              <table className="w-full table-fixed text-left">
                <thead className="sticky top-0 bg-[#f5f5f5] text-base font-bold text-foreground/60">
                  <tr>
                    <th className="px-3 py-2.5 sm:px-4">Từ ngữ</th>
                    <th className="w-20 px-2 py-2.5 sm:w-32 sm:px-4">Hợp lệ</th>
                    <th className="px-3 py-2.5 sm:w-60 sm:px-4">Lý do</th>
                  </tr>
                </thead>
                <tbody>
                  {/* Từ không hợp lệ lên đầu để thấy ngay, không phải cuộn tìm */}
                  {preview.invalidWords.map(({ word, reason }) => (
                    <PreviewRow key={`x ${word}`} word={word} reason={reason} />
                  ))}
                  {preview.validWords.map((word) => (
                    <PreviewRow key={word} word={word} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => inputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              read(event.dataTransfer.files[0]);
            }}
            className={cn(
              "flex h-41 flex-col items-center justify-center gap-2 rounded-[14px] border-2 border-dashed border-foreground/40 bg-foreground/3 px-4 hover:border-primary",
              isDragging && "border-primary bg-primary/8",
            )}
          >
            <FileUp className="pointer-events-none size-8" />
            <span className="pointer-events-none text-lg font-bold">
              {isBusy ? "Đang đọc file…" : "Kéo file vào đây hoặc bấm để chọn"}
            </span>
            <span className="pointer-events-none text-[15px] font-medium text-foreground/60">
              .xlsx, tối đa 1 MB và 2.000 từ
            </span>
          </button>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-base font-medium text-foreground/60">
              Điền từ vào cột A, bắt đầu từ ô A2.
            </p>
            <a
              href="/files/mau-tu-cam.xlsx"
              download
              className="shrink-0 font-bold text-primary hover:underline"
            >
              Tải file mẫu
            </a>
          </div>
          {error && (
            <p
              role="alert"
              className="text-base font-semibold text-destructive"
            >
              {error}
            </p>
          )}
        </div>
      )}

      <div className="flex justify-end gap-3">
        <Button
          type="button"
          className={actionButton("secondary")}
          disabled={isBusy}
          onClick={onClose}
        >
          Hủy
        </Button>
        {preview && (
          <Button
            type="button"
            className={actionButton("primary")}
            disabled={isBusy || total === 0}
            onClick={save}
          >
            {total > 0 ? `Lưu ${formatNumber(total)} từ` : "Lưu"}
          </Button>
        )}
      </div>
    </AppDialog>
  );
}
