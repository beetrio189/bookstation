import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { AdminStatsPage } from "./-stats-page";

export const Route = createFileRoute("/admin/stats/")({
  // Chỉ admin: KDV mở link thẳng thì về trang đầu khu quản trị
  beforeLoad: () => {
    if (getRole() !== "admin") {
      throw redirect({ to: "/admin" });
    }
  },
  head: () => ({ meta: [{ title: "Thống kê | BookStation" }] }),
  component: AdminStatsPage,
});
