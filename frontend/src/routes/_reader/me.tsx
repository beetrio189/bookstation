import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { MyInfo } from "@/components/my-info";
import { getRole } from "@/lib/session";

// Khu độc giả cho cả khách vào, riêng trang này phải đăng nhập
export const Route = createFileRoute("/_reader/me")({
  beforeLoad: () => {
    if (getRole() === null) {
      throw redirect({ to: "/login" });
    }
  },
  head: () => ({ meta: [{ title: "Thông tin của tôi | BookStation" }] }),
  component: MyInfoPage,
});

function MyInfoPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1432px] flex-col gap-4 px-4 pt-3 md:gap-6 md:pt-8">
      <nav className="flex min-w-0 items-center gap-1 text-sm font-medium text-foreground/60 md:text-lg">
        <Link
          to="/"
          className="shrink-0 font-semibold text-primary hover:underline"
        >
          Trang chủ
        </Link>
        <ChevronRight className="size-4 shrink-0" />
        <span className="truncate">Thông tin của tôi</span>
      </nav>
      <h1 className="text-2xl font-bold md:text-[32px]">Thông tin của tôi</h1>
      <MyInfo />
    </div>
  );
}
