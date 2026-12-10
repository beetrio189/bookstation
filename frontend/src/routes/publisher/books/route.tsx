import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";

// Biên tập viên quản lý sách. Chủ NXB chỉ xem danh sách (bấm sách mở thống kê):
// mở link thêm/sửa sách thì về danh sách
export const Route = createFileRoute("/publisher/books")({
  beforeLoad: ({ location }) => {
    const role = getRole();

    if (
      role === "publisher" &&
      location.pathname.replace(/\/+$/, "") !== "/publisher/books"
    ) {
      throw redirect({ to: "/publisher/books" });
    }

    if (role !== "editor" && role !== "publisher") {
      throw redirect({ to: "/publisher" });
    }
  },
});
