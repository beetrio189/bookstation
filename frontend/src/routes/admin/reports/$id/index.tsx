import { createFileRoute } from "@tanstack/react-router";
import { ReportDetailPage } from "./-report-detail";

export const Route = createFileRoute("/admin/reports/$id/")({
  head: () => ({ meta: [{ title: "Khiếu nại | BookStation" }] }),
  component: ReportDetailPage,
});
