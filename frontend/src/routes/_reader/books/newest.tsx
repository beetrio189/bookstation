import { createFileRoute } from "@tanstack/react-router";
import { fetchNewestBooks } from "@/lib/reader";
import { BookListPage } from "./-book-list-page";

export const Route = createFileRoute("/_reader/books/newest")({
  component: NewestBooksPage,
});

// Sách mới / xem tất cả (Figma "Sách mới (xem tất cả)")
function NewestBooksPage() {
  return <BookListPage title="Sách mới" load={fetchNewestBooks} />;
}
