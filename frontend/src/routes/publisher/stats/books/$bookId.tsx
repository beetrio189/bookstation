import { createFileRoute, redirect } from "@tanstack/react-router";
import { getRole } from "@/lib/session";
import { BookStatsPage } from "../-book-stats-page";

export const Route = createFileRoute("/publisher/stats/books/$bookId")({
  beforeLoad: () => {
    if (getRole() !== "publisher") {
      throw redirect({ to: "/publisher" });
    }
  },
  head: () => ({ meta: [{ title: "Thống kê sách | BookStation" }] }),
  component: BookStatsRoute,
});

function BookStatsRoute() {
  const { bookId } = Route.useParams();

  // key: đổi sách thì tải lại từ đầu (khoảng ngày theo ngày tạo sách mới)
  return <BookStatsPage key={bookId} bookId={bookId} />;
}
