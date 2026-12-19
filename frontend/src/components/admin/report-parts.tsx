import { ExternalLink } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { actionButton } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/staff";
import {
  REPORT_STATUS_LABELS,
  type ReportClosing,
  type ReportStatus,
} from "@/lib/reports";
import { cn } from "@/lib/utils";

// Phần dùng chung của trang khiếu nại khu quản trị (/admin/reports) và khu NXB (/publisher/reports)

const STATUS_CLASSES: Record<ReportStatus, string> = {
  pending: "bg-[#f59e0b]/16 text-[#b56b00]",
  resolved: "bg-[#21a661]/14 text-[#128045]",
  dismissed: "bg-foreground/10 text-foreground/70",
};

// Figma component "Nhãn khiếu nại"
export function ReportStatusBadge({ status }: { status: ReportStatus }) {
  return (
    <span
      className={cn(
        "w-fit shrink-0 rounded-full px-3 py-1.5 text-[15px] font-bold whitespace-nowrap",
        STATUS_CLASSES[status],
      )}
    >
      {REPORT_STATUS_LABELS[status]}
    </span>
  );
}

// Nhãn đỏ "Bị khóa" / "Đình chỉ", nhãn xám "Đang ẩn"
export function MarkBadge({
  children,
  tone = "danger",
}: {
  children: ReactNode;
  tone?: "danger" | "muted";
}) {
  return (
    <span
      className={cn(
        "w-fit shrink-0 rounded-full px-3 py-1 text-[15px] font-bold whitespace-nowrap",
        tone === "danger"
          ? "bg-[#ff6d6d]/14 text-[#ff6d6d]"
          : "bg-foreground/10 text-foreground/70",
      )}
    >
      {children}
    </span>
  );
}

// Tên đã bị xóa: chỉ hiện tên, không bấm được
export function DeletedName({ name }: { name: string }) {
  return (
    <span className="text-foreground/60">
      {name} <span className="text-base text-foreground/45">(đã bị xóa)</span>
    </span>
  );
}

// Link xanh có biểu tượng mở tab mới (giữ trang khiếu nại để quay lại đóng)
export function NewTabLink({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className="inline-flex items-center gap-1.5 font-bold text-primary hover:underline"
    >
      <span className="wrap-anywhere">{children}</span>
      <ExternalLink className="size-4.5 shrink-0" />
    </a>
  );
}

// Ô chọn ngày của bộ lọc (YYYY-MM-DD, giờ Việt Nam do BE tính)
export function DateFilter({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value?: string;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
}) {
  return (
    <label className="flex h-14 w-full shrink-0 items-center gap-3 rounded-[20px] border-2 border-foreground bg-white/60 px-5 focus-within:border-primary sm:w-62.5">
      <span className="shrink-0 text-lg font-medium text-foreground/60">
        {label}:
      </span>
      <input
        type="date"
        value={value ?? ""}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value || undefined)}
        aria-label={`${label} ngày`}
        className="min-w-0 flex-1 bg-transparent text-lg font-medium outline-none"
      />
    </label>
  );
}

export const isDateOnly = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);

/** Khối "Đã xử lý bởi … · thời gian" + ghi chú (khiếu nại đã đóng) */
export function ClosingBox({
  status,
  closing,
}: {
  status: ReportStatus;
  closing: ReportClosing;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-foreground/4 px-6 py-5 text-lg">
      <p className="font-bold wrap-anywhere text-foreground/80">
        {status === "resolved" ? "Đã xử lý" : "Đã bác bỏ"}
        {closing.closedBy && ` bởi ${closing.closedBy}`}
        {closing.closedAt && ` · ${formatDateTime(closing.closedAt)}`}
      </p>
      {closing.closeNote && (
        <p className="font-medium wrap-anywhere whitespace-pre-line text-foreground/80">
          Ghi chú: {closing.closeNote}
        </p>
      )}
    </div>
  );
}

/**
 * Hai nút "Bác bỏ" / "Đã xử lý" + hộp thoại ghi chú. `basePath` là /admin/reports/:id
 * hoặc /publisher/reports/:id. Xong (hoặc người khác vừa đóng) thì `onChanged` tải lại.
 */
export function ReportCloseActions({
  basePath,
  onChanged,
  onGone,
}: {
  basePath: string;
  onChanged: () => void;
  onGone: () => void;
}) {
  const [action, setAction] = useState<"resolve" | "dismiss" | null>(null);
  const post = (path: string) => (note: string) =>
    api(`${basePath}/${path}`, {
      method: "POST",
      auth: true,
      silent: true,
      body: { note },
    });

  return (
    <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
      <Button
        className={actionButton("secondary")}
        onClick={() => setAction("dismiss")}
      >
        Bác bỏ
      </Button>
      <Button
        className={actionButton("primary")}
        onClick={() => setAction("resolve")}
      >
        Đã xử lý
      </Button>

      <NoteConfirmDialog
        open={action === "resolve"}
        onOpenChange={(open) => setAction(open ? "resolve" : null)}
        title="Đánh dấu đã xử lý?"
        description="Người gửi sẽ nhận email báo khiếu nại đã được xử lý (không kèm ghi chú). Ghi chú được lưu vào nhật ký."
        placeholder="VD: Đã khóa tài khoản vì tên phản cảm"
        confirmLabel="Đã xử lý"
        submit={post("resolve")}
        onDone={() => {
          toast.success("Đã đánh dấu khiếu nại đã xử lý");
          onChanged();
        }}
        onGone={onGone}
      />
      <NoteConfirmDialog
        open={action === "dismiss"}
        onOpenChange={(open) => setAction(open ? "dismiss" : null)}
        title="Bác bỏ khiếu nại?"
        description="Người gửi sẽ nhận email báo khiếu nại đã được xem xét và không thấy vi phạm (không kèm ghi chú)."
        placeholder="VD: Tên hiển thị không vi phạm quy định"
        confirmLabel="Bác bỏ"
        submit={post("dismiss")}
        onDone={() => {
          toast.success("Đã bác bỏ khiếu nại");
          onChanged();
        }}
        onGone={onGone}
      />
    </div>
  );
}

// Dòng của danh sách khiếu nại mở trang chi tiết
export const REPORT_ROW_CLASS =
  "flex flex-col gap-2 border-t border-foreground/8 px-5 py-4 hover:bg-foreground/3 xl:grid xl:items-center xl:gap-x-4 xl:px-7 xl:py-4.5";

// Người gửi trong danh sách; đã bị xóa thì "Tên (đã xóa)". Khiếu nại do model lọc lời bình
// tạo (không có reporterId, tên "Hệ thống moderation") thì chỉ hiện tên
export function ReporterName({
  item,
}: {
  item: { reporterId?: string; reporterName: string };
}) {
  return item.reporterId || item.reporterName === "Hệ thống moderation" ? (
    <>{item.reporterName}</>
  ) : (
    <span className="text-foreground/50">
      {item.reporterName} <span className="text-[15px]">(đã xóa)</span>
    </span>
  );
}
