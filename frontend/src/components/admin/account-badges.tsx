import type { AccountStatus, PublisherStatus } from "@/lib/publishers";
import { cn } from "@/lib/utils";

const BADGE = "w-fit rounded-full px-3 py-1.5 text-[15px] font-bold";

// Đã nhận / Chưa nhận mật khẩu (worker đã gửi mật khẩu hay chưa, hoặc vừa bị đặt lại)
export function PasswordBadge({ hasPassword }: { hasPassword: boolean }) {
  return (
    <span
      className={cn(
        BADGE,
        hasPassword
          ? "bg-primary/14 text-primary"
          : "bg-[#ff6d6d]/14 text-[#ff6d6d]",
      )}
    >
      {hasPassword ? "Đã nhận" : "Chưa nhận"}
    </span>
  );
}

// Trạng thái tài khoản và đình chỉ của NXB: "Đã khóa" (users.status), "Đình chỉ"
// (publishers.status), có thể cả hai; không có gì thì "Hoạt động"
// (Figma: dạng nhãn ở trang chi tiết, dạng chữ ở cột Trạng thái của bảng)
export function PublisherStatusBadges({
  status,
  publisherStatus,
  asCell = false,
}: {
  status: AccountStatus;
  publisherStatus: PublisherStatus;
  asCell?: boolean;
}) {
  if (status === "active" && publisherStatus === "active") {
    return asCell ? (
      <span className="text-[17px] font-semibold">Hoạt động</span>
    ) : (
      <span className={cn(BADGE, "bg-foreground/14")}>Hoạt động</span>
    );
  }

  return (
    <span className="flex flex-wrap gap-2">
      {status === "locked" && (
        <span className={cn(BADGE, "bg-[#ff6d6d]/14 text-[#ff6d6d]")}>
          Đã khóa
        </span>
      )}
      {publisherStatus === "suspended" && (
        <span className={cn(BADGE, "bg-[#ff6d6d]/14 text-[#ff6d6d]")}>
          Đình chỉ
        </span>
      )}
    </span>
  );
}

// Trạng thái biên tập viên trong bảng ("Hoạt động" chữ thường, bị khóa là nhãn đỏ)
export function StatusCell({
  status,
  lockedLabel = "Đã khóa",
}: {
  status: AccountStatus;
  lockedLabel?: string;
}) {
  return status === "locked" ? (
    <span className={cn(BADGE, "bg-[#ff6d6d]/14 text-[#ff6d6d]")}>
      {lockedLabel}
    </span>
  ) : (
    <span className="text-[17px] font-semibold">Hoạt động</span>
  );
}
