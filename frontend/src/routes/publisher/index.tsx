import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";

// /publisher chưa có trang tổng quan: vào thẳng mục đầu tiên trên sidebar
export const Route = createFileRoute("/publisher/")({
  beforeLoad: () => {
    throw redirect({
      to: getRole() === "editor" ? "/publisher/books" : "/publisher/editors",
    });
  },
});
