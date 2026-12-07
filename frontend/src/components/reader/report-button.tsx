import { useNavigate } from "@tanstack/react-router";
import { Flag } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import {
  createReport,
  REPORT_DESCRIPTION_MAX_LENGTH,
  REPORT_DIALOG_TITLES,
  type ReportTargetType,
} from "@/lib/reports";
import { getRole } from "@/lib/session";
import { cn } from "@/lib/utils";

const NOT_FOUND_STATUS = 404;

const VARIANTS = {
  // Header trang sách / trang cá nhân / trang NXB (Figma "Nút Báo cáo", Kiểu=Viền)
  outline:
    "h-10 shrink-0 gap-2 rounded-[10px] border-2 border-foreground/25 bg-transparent px-4 text-base font-bold text-foreground/80 hover:bg-foreground/5 [&_svg]:size-4.5",
  // Cuối mỗi đánh giá (Kiểu=Chữ)
  text: "h-auto gap-1.5 bg-transparent p-0 text-[15px] font-bold text-foreground/55 hover:bg-transparent hover:text-foreground [&_svg]:size-4",
};

/**
 * Nút "Báo cáo" + hộp thoại (Figma "Hộp thoại báo cáo"). Khách bấm thì đi đăng nhập;
 * staff (admin, KDV, NXB, BTV) không thấy nút. Nơi gọi tự ẩn nút với chính mình.
 */
export function ReportButton({
  targetType,
  targetId,
  targetName,
  variant = "outline",
  className,
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetName: string;
  variant?: keyof typeof VARIANTS;
  className?: string;
}) {
  const navigate = useNavigate();
  const role = getRole();
  const [open, setOpen] = useState(false);

  if (role !== null && role !== "reader") {
    return null;
  }

  return (
    <>
      <Button
        type="button"
        onClick={() =>
          role === null ? void navigate({ to: "/login" }) : setOpen(true)
        }
        className={cn(VARIANTS[variant], className)}
      >
        <Flag />
        Báo cáo
      </Button>
      {open && (
        <ReportDialog
          targetType={targetType}
          targetId={targetId}
          targetName={targetName}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function ReportDialog({
  targetType,
  targetId,
  targetName,
  onClose,
}: {
  targetType: ReportTargetType;
  targetId: string;
  targetName: string;
  onClose: () => void;
}) {
  const id = useId();
  const [description, setDescription] = useState("");
  const [fieldError, setFieldError] = useState<string>();
  const [error, setError] = useState<string>();
  const [isPending, setIsPending] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = description.trim();

    if (!trimmed) {
      setFieldError("Vui lòng nhập lý do");
      return;
    }

    setIsPending(true);
    setError(undefined);

    try {
      await createReport({ targetType, targetId, description: trimmed });
      onClose();
      toast.success("Đã gửi báo cáo, chúng tôi sẽ xem xét");
    } catch (cause) {
      // Lỗi hệ thống (429 thao tác quá nhanh, 5xx, mất mạng) api.ts đã báo toast
      if (cause instanceof ApiError && !isSystemError(cause.status)) {
        setError(
          cause.status === NOT_FOUND_STATUS
            ? "Nội dung này không còn hoặc đã bị ẩn"
            : cause.message,
        );
      }
    } finally {
      setIsPending(false);
    }
  };

  return (
    <AppDialog
      open
      onOpenChange={(next) => !next && onClose()}
      width={560}
      title={REPORT_DIALOG_TITLES[targetType]}
      description={
        <span className="text-lg font-semibold wrap-anywhere text-foreground/70">
          {targetName}
        </span>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <BoxedTextarea
            id={`${id}-description`}
            label="Lý do *"
            placeholder="Mô tả vi phạm bạn thấy"
            rows={4}
            maxLength={REPORT_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              setFieldError(undefined);
            }}
            error={fieldError}
          />
          <p className="text-right text-[15px] font-semibold text-foreground/50">
            {description.length.toLocaleString("vi-VN")}/
            {REPORT_DESCRIPTION_MAX_LENGTH.toLocaleString("vi-VN")}
          </p>
          {error && (
            <p role="alert" className="text-base font-semibold text-[#ff6d6d]">
              {error}
            </p>
          )}
        </div>
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={isPending}
            className={actionButton("danger")}
          >
            {isPending ? "Đang gửi…" : "Gửi báo cáo"}
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
