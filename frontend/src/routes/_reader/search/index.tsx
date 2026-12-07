import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { PublisherTile } from "@/components/reader/publisher-tile";
import { Button } from "@/components/ui/button";
import type { PublisherCard } from "@/lib/publisher-page";
import type { BookListItem } from "@/lib/reader";
import { searchString } from "@/lib/search";
import {
  searchBooks,
  searchPublishers,
  type SearchPosition,
} from "@/lib/search-results";
import { cn } from "@/lib/utils";
import { BookRow, BookRowSkeleton } from "../books/-book-list-page";

// Khớp giới hạn của BE (backend/src/modules/search/dto/search.query.ts)
const KEYWORD_MAX_LENGTH = 100;

export const Route = createFileRoute("/_reader/search/")({
  // Từ khóa và tab nằm trên URL: gửi link hay bấm quay lại vẫn giữ nguyên
  validateSearch: (
    search: Record<string, unknown>,
  ): { q?: string; tab?: "publishers" } => ({
    q:
      searchString(search.q)
        ?.replace(/\s+/g, " ")
        .trim()
        .slice(0, KEYWORD_MAX_LENGTH) || undefined,
    tab: search.tab === "publishers" ? "publishers" : undefined,
  }),
  head: () => ({ meta: [{ title: "Tìm kiếm – BookStation" }] }),
  component: SearchPage,
});

/**
 * Figma "Tìm kiếm / Kết quả – Sách", "Kết quả – Nhà xuất bản", "Không có kết quả" và bản
 * mobile: 2 tab, khớp nhất trước, "Xem thêm" lấy tiếp từ `next`. Không đếm tổng số.
 */
function SearchPage() {
  const { q, tab } = Route.useSearch();

  return (
    <div className="mx-auto flex w-full max-w-[1032px] flex-col gap-3 px-4 pt-3 md:gap-4 md:pt-12">
      <h1 className="text-xl font-bold wrap-anywhere uppercase md:text-[28px]">
        {q ? `Kết quả cho “${q}”` : "Tìm kiếm"}
      </h1>

      {!q ? (
        <Message text="Gõ tên sách, tác giả hoặc nhà xuất bản vào ô tìm kiếm ở trên." />
      ) : (
        <>
          <div className="flex gap-7 md:gap-9" role="tablist">
            <TabLink
              label="Sách"
              isActive={tab !== "publishers"}
              search={{ q }}
            />
            <TabLink
              label="Nhà xuất bản"
              isActive={tab === "publishers"}
              search={{ q, tab: "publishers" }}
            />
          </div>
          {/* key: đổi từ khóa thì tải lại từ đầu */}
          {tab === "publishers" ? (
            <PublishersResults key={q} keyword={q} />
          ) : (
            <BooksResults key={q} keyword={q} />
          )}
        </>
      )}
    </div>
  );
}

function TabLink({
  label,
  isActive,
  search,
}: {
  label: string;
  isActive: boolean;
  search: { q: string; tab?: "publishers" };
}) {
  return (
    <Link
      to="/search"
      search={search}
      replace
      role="tab"
      aria-selected={isActive}
      className={cn(
        "flex flex-col gap-1.5 text-lg font-bold md:gap-2 md:text-2xl",
        isActive
          ? "text-foreground"
          : "text-foreground/50 hover:text-foreground/75",
      )}
    >
      {label}
      <span
        className={cn("h-0.75 rounded-full md:h-1", isActive && "bg-primary")}
      />
    </Link>
  );
}

function Message({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-white px-4 py-12 text-center md:rounded-[20px]">
      <p className="text-base font-medium text-foreground/60 md:text-lg">
        {text}
      </p>
      {action}
    </div>
  );
}

function LoadMore({
  isLoading,
  onClick,
}: {
  isLoading: boolean;
  onClick: () => void;
}) {
  return (
    <div className="flex justify-center pt-2 md:pt-4">
      <Button
        type="button"
        onClick={onClick}
        disabled={isLoading}
        className="h-12 w-full rounded-[10px] px-10 text-base font-bold md:w-auto md:text-lg"
      >
        {isLoading ? "Đang tải…" : "Xem thêm"}
      </Button>
    </div>
  );
}

function RetryMessage({ onRetry }: { onRetry: () => void }) {
  return (
    <Message
      text="Không tải được kết quả tìm kiếm."
      action={
        <Button
          type="button"
          onClick={onRetry}
          className="h-11 rounded-[10px] px-10 text-base font-bold"
        >
          Thử lại
        </Button>
      }
    />
  );
}

// Tab Sách: dạng hàng như trang Sách mới, 10 cuốn mỗi lần
function BooksResults({ keyword }: { keyword: string }) {
  // null = đang tải lần đầu
  const [books, setBooks] = useState<BookListItem[] | null>(null);
  const [next, setNext] = useState<SearchPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    searchBooks(keyword)
      .then((page) => {
        setBooks(page.books);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, [keyword]);

  const loadMore = () => {
    setIsLoadingMore(true);
    searchBooks(keyword, next)
      .then((page) => {
        setBooks((current) => [...(current ?? []), ...page.books]);
        setNext(page.next);
      })
      // Giữ nguyên `next` để bấm lại được
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  if (hasError) {
    return (
      <RetryMessage
        onRetry={() => {
          setHasError(false);
          loadFirstPage();
        }}
      />
    );
  }

  if (books === null) {
    return (
      <div className="flex flex-col gap-3 md:gap-4">
        <BookRowSkeleton />
        <BookRowSkeleton />
        <BookRowSkeleton />
      </div>
    );
  }

  if (books.length === 0) {
    return (
      <Message
        text={`Không tìm thấy sách nào cho “${keyword}”. Thử từ khóa khác, hoặc tên tác giả.`}
      />
    );
  }

  return (
    <>
      <div className="flex flex-col gap-3 md:gap-4">
        {books.map((book) => (
          <BookRow key={book.id} book={book} />
        ))}
      </div>
      {next && <LoadMore isLoading={isLoadingMore} onClick={loadMore} />}
    </>
  );
}

// Tab Nhà xuất bản: lưới thẻ như trang /publishers (2 / 4 / 5 cột), 20 NXB mỗi lần
function PublishersResults({ keyword }: { keyword: string }) {
  const [publishers, setPublishers] = useState<PublisherCard[] | null>(null);
  const [next, setNext] = useState<SearchPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    searchPublishers(keyword)
      .then((page) => {
        setPublishers(page.publishers);
        setNext(page.next);
      })
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, [keyword]);

  const loadMore = () => {
    setIsLoadingMore(true);
    searchPublishers(keyword, next)
      .then((page) => {
        setPublishers((current) => [...(current ?? []), ...page.publishers]);
        setNext(page.next);
      })
      .catch(() => undefined)
      .finally(() => setIsLoadingMore(false));
  };

  if (hasError) {
    return (
      <RetryMessage
        onRetry={() => {
          setHasError(false);
          loadFirstPage();
        }}
      />
    );
  }

  if (publishers === null) {
    return (
      <div className="grid animate-pulse grid-cols-2 gap-4 sm:grid-cols-4 md:gap-6 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-48 rounded-2xl bg-white/70" />
        ))}
      </div>
    );
  }

  if (publishers.length === 0) {
    return (
      <Message text={`Không tìm thấy nhà xuất bản nào cho “${keyword}”.`} />
    );
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:gap-6 lg:grid-cols-5">
        {publishers.map((publisher) => (
          <PublisherTile key={publisher.id} publisher={publisher} />
        ))}
      </div>
      {next && <LoadMore isLoading={isLoadingMore} onClick={loadMore} />}
    </>
  );
}
