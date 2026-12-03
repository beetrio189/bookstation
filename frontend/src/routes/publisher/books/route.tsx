import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";

// Chỉ biên tập viên quản lý sách: chủ NXB mở link thẳng thì về trang đầu khu
export const Route = createFileRoute("/publisher/books")({
  beforeLoad: () => {
    if (getRole() !== "editor") {
      throw redirect({ to: "/publisher" });
    }
  },
});
