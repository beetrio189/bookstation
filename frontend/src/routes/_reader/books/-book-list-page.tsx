import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { BookCover, RatingLine } from "@/components/reader/book-card";
import { Button } from "@/components/ui/button";
import type { BookListItem, BookPage } from "@/lib/reader";

// Một cuốn trong danh sách (Figma component "Hàng sách (danh sách)"); mobile bỏ mô tả, tác giả và NXB tách 2 dòng
export function BookRow({ book }: { book: BookListItem }) {
  return (
    <article className="flex gap-3.5 rounded-2xl bg-white p-3 md:gap-6 md:rounded-[20px] md:p-5">
      <Link
        to="/books/$slug"
        params={{ slug: book.slug }}
        tabIndex={-1}
        className="w-18 shrink-0 self-start md:w-25"
      >
        <BookCover book={book} className="rounded-lg" />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 md:gap-1.5">
        <h2
          title={book.title}
          className="line-clamp-2 text-base font-bold wrap-anywhere md:text-[22px]"
        >
          <Link
            to="/books/$slug"
            params={{ slug: book.slug }}
            className="hover:underline"
          >
            {book.title}
          </Link>
        </h2>
        <p className="text-sm font-medium wrap-anywhere text-foreground/70 md:hidden">
          {book.authors.join(", ")}
        </p>
        <p className="text-sm font-medium wrap-anywhere text-foreground/70 md:hidden">
          {book.publisherName}
        </p>
        <p className="hidden text-[17px] font-medium wrap-anywhere text-foreground/70 md:block">
          {book.authors.join(", ")} · {book.publisherName}
        </p>
        <RatingLine
          ratingAvg={book.ratingAvg}
          ratingCount={book.ratingCount}
          ratingScore={book.ratingScore}
          className="text-sm md:text-[17px]"
        />
        {book.description && (
          <p className="hidden text-base/[1.4] font-normal wrap-anywhere text-foreground/75 md:line-clamp-3">
            {book.description}
          </p>
        )}
      </div>
    </article>
  );
}

// Khung xám giữ chỗ lúc tải lần đầu
export function BookRowSkeleton() {
  return (
    <div className="flex animate-pulse gap-3.5 rounded-2xl bg-white p-3 md:gap-6 md:rounded-[20px] md:p-5">
      <div className="aspect-[2/3] w-18 shrink-0 rounded-lg bg-foreground/8 md:w-25" />
      <div className="flex flex-1 flex-col gap-2 pt-1">
        <div className="h-5 w-1/2 rounded bg-foreground/8" />
        <div className="h-4 w-1/3 rounded bg-foreground/8" />
        <div className="h-4 w-1/4 rounded bg-foreground/8" />
      </div>
    </div>
  );
}

/**
 * Trang "Xem tất cả" của một hàng sách trang chủ (Figma "Sách mới (xem tất cả)"):
 * 10 cuốn mỗi lần, "Xem thêm" lấy tiếp từ `next` (keyset). Dùng cho Sách mới và
 * Đánh giá cao nhất; khác nhau ở tiêu đề và hàm tải.
 */
export function BookListPage<Position>({
  title,
  load,
}: {
  title: string;
  load: (after?: Position) => Promise<BookPage<Position>>;
}) {
  // null = đang tải lần đầu
  const [books, setBooks] = useState<BookListItem[] | null>(null);
  const [next, setNext] = useState<Position | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    load()
      .then((page) => {
        setBooks(page.books);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lần đầu khi vào trang
  useEffect(loadFirstPage, []);

  const retry = () => {
    setHasError(false);
    loadFirstPage();
  };

  const loadMore = () => {
    setIsLoadingMore(true);
    load(next)
      .then((page) => {
        setBooks((current) => [...(current ?? []), ...page.books]);
        setNext(page.next);
      })
      // Giữ nguyên `next` để bấm lại được
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  return (
    <div className="mx-auto flex w-full max-w-[1032px] flex-col gap-3 px-4 pt-3 md:gap-4 md:pt-12">
      <nav className="flex items-center gap-1 text-sm font-medium text-foreground/60 md:text-lg">
        <Link to="/" className="font-semibold text-primary hover:underline">
          Trang chủ
        </Link>
        <ChevronRight className="size-4" />
        <span>{title}</span>
      </nav>
      <h1 className="text-xl font-bold uppercase md:text-[28px]">{title}</h1>

      {hasError ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-base font-medium text-foreground/60 md:text-lg">
            Không tải được danh sách sách.
          </p>
          <Button
            type="button"
            onClick={retry}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        </div>
      ) : books === null ? (
        <div className="flex flex-col gap-3 md:gap-4">
          <BookRowSkeleton />
          <BookRowSkeleton />
          <BookRowSkeleton />
        </div>
      ) : books.length === 0 ? (
        <p className="py-12 text-center text-base font-medium text-foreground/60 md:text-lg">
          Chưa có sách nào.
        </p>
      ) : (
        <>
          <div className="flex flex-col gap-3 md:gap-4">
            {books.map((book) => (
              <BookRow key={book.id} book={book} />
            ))}
          </div>
          {next && (
            <div className="flex justify-center pt-2 md:pt-4">
              <Button
                type="button"
                onClick={loadMore}
                disabled={isLoadingMore}
                className="h-12 w-full rounded-[10px] px-10 text-base font-bold md:w-auto md:text-lg"
              >
                {isLoadingMore ? "Đang tải…" : "Xem thêm"}
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
