import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { EditorsList } from "./-editors-list";

export const Route = createFileRoute("/admin/publishers/$id/editors/")({
  head: () => ({ meta: [{ title: "Biên tập viên | BookStation" }] }),
  // Biên tập viên chỉ admin xem; role khác về trang chi tiết NXB
  beforeLoad: ({ params }) => {
    if (getRole() !== "admin") {
      throw redirect({
        to: "/admin/publishers/$id",
        params: { id: params.id },
      });
    }
  },
  component: EditorsList,
});
