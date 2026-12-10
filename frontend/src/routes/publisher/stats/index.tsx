import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { PublisherStatsPage } from "./-stats-page";

export const Route = createFileRoute("/publisher/stats/")({
  // Chỉ chủ NXB: biên tập viên mở link thẳng thì về trang đầu khu
  beforeLoad: () => {
    if (getRole() !== "publisher") {
      throw redirect({ to: "/publisher" });
    }
  },
  head: () => ({ meta: [{ title: "Thống kê | BookStation" }] }),
  component: PublisherStatsPage,
});
