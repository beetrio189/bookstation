import { createFileRoute } from "@tanstack/react-router";
import { fetchTopRatedBooks } from "@/lib/reader";
import { BookListPage } from "./-book-list-page";

export const Route = createFileRoute("/_reader/books/top-rated")({
  component: TopRatedBooksPage,
});

// Đánh giá cao nhất / xem tất cả: cùng khung với "Sách mới (xem tất cả)", xếp theo điểm Bayes
function TopRatedBooksPage() {
  return <BookListPage title="Đánh giá cao nhất" load={fetchTopRatedBooks} />;
}
