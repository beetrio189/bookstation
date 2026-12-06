import { stateOf, type SurveyState } from "@/lib/surveys";
import { cn } from "@/lib/utils";

// Chấm màu + chữ: Sắp tới / Đang chạy / Đã kết thúc
export function SurveyStateLabel({
  state,
  className,
}: {
  state: SurveyState;
  className?: string;
}) {
  const { label, dot } = stateOf(state);

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className={cn("size-2.5 shrink-0 rounded-full", dot)} />
      {label}
    </span>
  );
}

export function HiddenBadge() {
  return (
    <span className="shrink-0 rounded-full bg-foreground/14 px-3 py-0.5 text-[13px] font-bold">
      Đang ẩn
    </span>
  );
}
