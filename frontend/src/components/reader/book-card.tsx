import { Star } from "lucide-react";
import { Popover } from "radix-ui";
import { useRef, useState } from "react";
import type { BookSummary } from "@/lib/reader";
import { cn } from "@/lib/utils";

// 2 chữ số thập phân kiểu Việt Nam: 4.9 → "4,90"
const formatRating = (value: number) =>
  value.toLocaleString("vi-VN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/**
 * "★ 4,90 (312)"; sách chưa có đánh giá cũng hiện "★ 0,00 (0)". Có điểm Bayes thì rê
 * chuột (desktop) hoặc chạm (mobile) vào điểm hiện tooltip "Điểm Bayes: 4,85 · Điểm
 * trung bình: 4,90" (Figma "Tooltip / Điểm sách"), kể cả khi điểm là 0.
 */
export function RatingLine({
  ratingAvg,
  ratingCount,
  ratingScore,
  className,
}: Pick<BookSummary, "ratingAvg" | "ratingCount" | "ratingScore"> & {
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  // Chuột: mở/đóng theo rê chuột, bấm không đóng tooltip; chạm: Popover tự bật/tắt
  const pointerType = useRef("");

  // Dữ liệu mock có thể thiếu ratingAvg: coi như 0 (tạm, tới khi bỏ mock)
  const avg = ratingAvg ?? 0;
  const line = (
    <>
      <Star className="size-[1em] fill-[#faa819] text-[#faa819]" />
      {formatRating(avg)} ({ratingCount.toLocaleString("vi-VN")})
    </>
  );

  if (ratingScore === undefined) {
    return (
      <p className={cn("flex items-center gap-1 font-semibold", className)}>
        {line}
      </p>
    );
  }

  return (
    <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
      <Popover.Trigger asChild>
        <button
          type="button"
          onPointerDown={(event) => (pointerType.current = event.pointerType)}
          onPointerEnter={(event) => {
            if (event.pointerType === "mouse") setIsOpen(true);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType === "mouse") setIsOpen(false);
          }}
          onClick={(event) => {
            if (pointerType.current === "mouse") event.preventDefault();
          }}
          className={cn(
            "flex w-fit cursor-default items-center gap-1 rounded text-left font-semibold outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
            className,
          )}
        >
          {line}
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side="top"
          sideOffset={4}
          collisionPadding={8}
          // Chỉ là tooltip: không kéo focus vào
          onOpenAutoFocus={(event) => event.preventDefault()}
          className="z-50 rounded-lg bg-[#181821] px-3 py-2 text-sm font-semibold whitespace-nowrap text-white shadow-lg"
        >
          Điểm Bayes: {formatRating(ratingScore)}
          <span className="mx-2 text-white/50">·</span>
          Điểm trung bình: {formatRating(avg)}
          <Popover.Arrow width={14} height={7} className="fill-[#181821]" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

// Ảnh bìa tỉ lệ 2:3 như Figma (200×300); chưa có ảnh hoặc ảnh lỗi thì hiện bìa mặc định
export function BookCover({
  book,
  className,
}: {
  book: Pick<BookSummary, "title" | "coverUrl">;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const src = book.coverUrl;
  const base = cn(
    "aspect-[2/3] w-full rounded-[10px] shadow-[0_4px_20px_rgba(0,0,0,0.18)]",
    className,
  );

  if (src && failedSrc !== src) {
    return (
      <img
        src={src}
        alt={book.title}
        loading="lazy"
        onError={() => setFailedSrc(src)}
        className={cn(base, "object-cover")}
      />
    );
  }

  return (
    <div
      className={cn(
        base,
        "flex items-center justify-center bg-linear-to-br from-[#e2dccb] to-[#cfc6ad] p-3 text-center text-sm font-bold text-foreground/60",
      )}
    >
      {book.title}
    </div>
  );
}

// Thẻ sách trên trang chủ (Figma "Trang chủ (mới)"): bìa, tên tối đa 2 dòng, tác giả, đánh giá
export function BookCard({ book }: { book: BookSummary }) {
  return (
    <article className="flex w-31 shrink-0 snap-start flex-col gap-2 md:w-44 xl:w-50 xl:gap-5">
      <BookCover book={book} />
      <div className="flex flex-col gap-0.5 xl:gap-1">
        <h3
          title={book.title}
          className="line-clamp-2 text-sm leading-snug font-bold md:text-base xl:text-xl"
        >
          {book.title}
        </h3>
        <p className="truncate text-xs font-medium text-foreground/60 md:text-sm xl:text-lg xl:text-foreground">
          {book.authors.join(", ")}
        </p>
        <RatingLine
          ratingAvg={book.ratingAvg}
          ratingCount={book.ratingCount}
          ratingScore={book.ratingScore}
          className="text-xs md:text-sm xl:text-base"
        />
      </div>
    </article>
  );
}
