import { Link } from "@tanstack/react-router";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { formatNumber } from "@/lib/plans";
import type { PublisherCard } from "@/lib/publisher-page";

// Thẻ NXB (Figma "Tất cả nhà xuất bản", dùng cả ở trang kết quả tìm kiếm): logo tròn, tên, số sách · số đánh giá
export function PublisherTile({ publisher }: { publisher: PublisherCard }) {
  return (
    <Link
      to="/publishers/$slug"
      params={{ slug: publisher.slug }}
      className="flex flex-col items-center gap-2 rounded-[14px] bg-white px-3 py-4.5 text-center transition-shadow hover:shadow-[0_4px_16px_rgba(0,0,0,0.08)] md:gap-2.5 md:rounded-2xl md:px-4 md:py-6"
    >
      <PublisherLogo publisher={publisher} className="w-18 md:w-24" />
      <span className="line-clamp-2 text-[15px] font-bold wrap-anywhere md:text-[17px]">
        {publisher.publisherName}
      </span>
      <span className="text-xs font-semibold text-foreground/60 md:text-sm">
        {formatNumber(publisher.bookCount)} sách ·{" "}
        {formatNumber(publisher.ratingCount)} đánh giá
      </span>
    </Link>
  );
}
