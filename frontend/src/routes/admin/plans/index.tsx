import { createFileRoute } from "@tanstack/react-router";
import { PlansList } from "./-plans-list";

export const Route = createFileRoute("/admin/plans/")({
  head: () => ({ meta: [{ title: "Gói hội viên | BookStation" }] }),
  component: PlansList,
});
