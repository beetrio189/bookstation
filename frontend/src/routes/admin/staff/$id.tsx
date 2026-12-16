import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { StaffDetail } from "./-staff-detail";

export const Route = createFileRoute("/admin/staff/$id")({
  // Chi tiết chỉ dành cho admin: role khác mở link thẳng thì về danh sách
  beforeLoad: () => {
    if (getRole() !== "admin") {
      throw redirect({ to: "/admin/staff" });
    }
  },
  head: () => ({ meta: [{ title: "Đội ngũ quản trị | BookStation" }] }),
  component: StaffDetail,
});
