import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Search } from "lucide-react";
import { useEffect, useState, type FocusEvent } from "react";
import { BookCover, RatingLine } from "@/components/reader/book-card";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { searchCatalog, type SearchResult } from "@/lib/reader";
import { cn } from "@/lib/utils";

const DEBOUNCE_MS = 300;

const GROUP_TITLE =
  "px-4 pt-3 pb-1.5 text-xs font-bold text-foreground/50 uppercase";
const ROW = "flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/5";

// Ô tìm sách + nhà xuất bản ở header (Figma "Tìm kiếm / Ô gợi ý"); gõ xong 300ms thì tìm,
// kết quả chia 2 nhóm. Enter hoặc "Xem tất cả kết quả" thì sang trang /search?q=
export function SearchBox({
  className,
  autoFocus = false,
}: {
  className?: string;
  autoFocus?: boolean;
}) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(autoFocus);
  // Gắn kết quả với từ khóa đã tìm: đang gõ dở thì biết kết quả đã cũ
  const [found, setFound] = useState<{
    q: string;
    result: SearchResult;
  } | null>(null);
  const keyword = query.trim();

  useEffect(() => {
    if (!keyword) {
      return;
    }

    let isStale = false;
    const timer = setTimeout(() => {
      searchCatalog(keyword)
        .then((result) => {
          if (!isStale) {
            setFound({ q: keyword, result });
          }
        })
        // Gọi ngầm khi đang gõ: lỗi thì coi như không có gợi ý
        .catch(() => {
          if (!isStale) {
            setFound({ q: keyword, result: { books: [], publishers: [] } });
          }
        });
    }, DEBOUNCE_MS);

    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [keyword]);

  // Bấm ra ngoài ô (kể cả ra ngoài danh sách kết quả) thì đóng
  const closeOnBlurOutside = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsOpen(false);
    }
  };

  const result = found?.q === keyword ? found.result : null;

  // Đi tới trang con / trang kết quả thì đóng danh sách, bỏ focus khỏi ô
  const close = () => {
    setIsOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  };

  const openResults = () => {
    if (!keyword) {
      return;
    }
    close();
    void navigate({ to: "/search", search: { q: keyword } });
  };
  const isEmpty = result && !result.books.length && !result.publishers.length;

  return (
    <div
      role="search"
      onBlur={closeOnBlurOutside}
      className={cn("relative", className)}
    >
      <label className="flex h-12 items-center gap-3 rounded-full border border-[#dcd9d1] bg-white px-5 focus-within:border-primary">
        <Search className="size-5.5 shrink-0" />
        <input
          type="search"
          value={query}
          autoFocus={autoFocus}
          maxLength={100}
          onChange={(event) => {
            setQuery(event.target.value);
            setIsOpen(true);
          }}
          onFocus={() => setIsOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setIsOpen(false);
            if (event.key === "Enter") openResults();
          }}
          placeholder="Tìm sách, nhà xuất bản..."
          aria-label="Tìm sách, nhà xuất bản"
          className="min-w-0 flex-1 bg-transparent text-base font-medium outline-none placeholder:text-foreground/50"
        />
      </label>

      {isOpen && keyword && (
        <div
          // tabIndex để bấm vào vùng kết quả không làm ô mất focus rồi đóng
          tabIndex={-1}
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-foreground/10 bg-white py-1.5 shadow-[0_8px_24px_rgba(0,0,0,0.12)] outline-none"
        >
          {!result && (
            <p className="px-4 py-3 text-sm font-medium text-foreground/55">
              Đang tìm...
            </p>
          )}
          {isEmpty && (
            <p className="px-4 py-3 text-sm font-medium text-foreground/55">
              Không tìm thấy sách hoặc nhà xuất bản nào cho “{keyword}”
            </p>
          )}

          {!!result?.books.length && (
            <section>
              <h4 className={GROUP_TITLE}>Sách</h4>
              {result.books.map((book) => (
                <Link
                  key={book.id}
                  to="/books/$slug"
                  params={{ slug: book.slug }}
                  onClick={close}
                  className={ROW}
                >
                  <BookCover
                    book={book}
                    className="w-10 rounded-md text-[0px] shadow-sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{book.title}</p>
                    <p className="truncate text-sm font-medium text-foreground/60">
                      {book.authors.join(", ")}
                    </p>
                    <RatingLine
                      ratingAvg={book.ratingAvg}
                      ratingCount={book.ratingCount}
                      className="text-xs"
                    />
                  </div>
                </Link>
              ))}
            </section>
          )}

          {!!result?.publishers.length && (
            <section>
              <h4 className={GROUP_TITLE}>Nhà xuất bản</h4>
              {result.publishers.map((publisher) => (
                <Link
                  key={publisher.id}
                  to="/publishers/$slug"
                  params={{ slug: publisher.slug }}
                  onClick={close}
                  className={ROW}
                >
                  <PublisherLogo publisher={publisher} className="w-10" />
                  <p className="truncate font-bold">
                    {publisher.publisherName}
                  </p>
                </Link>
              ))}
            </section>
          )}

          {result && !isEmpty && (
            <button
              type="button"
              onClick={openResults}
              className="mt-1.5 flex w-full items-center gap-1.5 border-t border-foreground/10 px-4 pt-3 pb-1.5 text-left text-[15px] font-bold text-primary hover:underline"
            >
              <span className="min-w-0 truncate">
                Xem tất cả kết quả cho “{keyword}”
              </span>
              <ChevronRight className="size-4.5 shrink-0" strokeWidth={2.5} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
