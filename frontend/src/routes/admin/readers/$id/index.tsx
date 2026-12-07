import { createFileRoute } from "@tanstack/react-router";
import { ReaderDetailPage } from "./-reader-detail";

export const Route = createFileRoute("/admin/readers/$id/")({
  head: () => ({ meta: [{ title: "Độc giả | BookStation" }] }),
  component: ReaderDetailPage,
});
