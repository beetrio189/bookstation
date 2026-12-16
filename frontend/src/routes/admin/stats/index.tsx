import { createFileRoute } from "@tanstack/react-router";
import { AdminStatsPage } from "./-stats-page";

export const Route = createFileRoute("/admin/stats/")({
  head: () => ({ meta: [{ title: "Thống kê | BookStation" }] }),
  component: AdminStatsPage,
});
