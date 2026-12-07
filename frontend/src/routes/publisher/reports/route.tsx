import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";

// Chỉ biên tập viên xử lý khiếu nại sách: chủ NXB mở link thẳng thì về trang đầu khu
export const Route = createFileRoute("/publisher/reports")({
  beforeLoad: () => {
    if (getRole() !== "editor") {
      throw redirect({ to: "/publisher" });
    }
  },
});
