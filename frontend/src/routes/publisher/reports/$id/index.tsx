import { createFileRoute } from "@tanstack/react-router";
import { PublisherReportDetailPage } from "./-report-detail";

export const Route = createFileRoute("/publisher/reports/$id/")({
  head: () => ({ meta: [{ title: "Khiếu nại | BookStation" }] }),
  component: PublisherReportDetailPage,
});
