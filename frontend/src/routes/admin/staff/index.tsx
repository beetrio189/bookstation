import { createFileRoute } from "@tanstack/react-router";
import { StaffList } from "./-staff-list";

export const Route = createFileRoute("/admin/staff/")({
  head: () => ({ meta: [{ title: "Đội ngũ quản trị | BookStation" }] }),
  component: StaffList,
});
