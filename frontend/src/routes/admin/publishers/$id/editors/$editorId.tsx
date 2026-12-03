import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { EditorDetail } from "./-editor-detail";

export const Route = createFileRoute("/admin/publishers/$id/editors/$editorId")(
  {
    head: () => ({ meta: [{ title: "Biên tập viên | BookStation" }] }),
    // Biên tập viên chỉ admin xem; KDV về trang chi tiết NXB
    beforeLoad: ({ params }) => {
      if (getRole() === "moderator") {
        throw redirect({
          to: "/admin/publishers/$id",
          params: { id: params.id },
        });
      }
    },
    component: EditorDetail,
  },
);
