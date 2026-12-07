import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { PublisherTile } from "@/components/reader/publisher-tile";
import { Button } from "@/components/ui/button";
import {
  fetchPublishers,
  type PublisherCard,
  type PublishersPosition,
} from "@/lib/publisher-page";

export const Route = createFileRoute("/_reader/publishers/")({
  head: () => ({ meta: [{ title: "Nhà xuất bản – BookStation" }] }),
  component: PublishersPage,
});

/**
 * Figma "Tất cả nhà xuất bản": lưới 2 / 4 / 5 cột (20 NXB mỗi lần chia đều), NXB nhiều lượt đánh giá trước,
 * 20 NXB mỗi lần, "Xem thêm" lấy tiếp từ `next` như trang Khảo sát đang mở.
 */
function PublishersPage() {
  const [publishers, setPublishers] = useState<PublisherCard[] | null>(null);
  const [next, setNext] = useState<PublishersPosition | undefined>();
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [hasError, setHasError] = useState(false);

  const loadFirstPage = () => {
    fetchPublishers()
      .then((page) => {
        setPublishers(page.publishers);
        setNext(page.next);
      })
      // Lỗi hệ thống đã có toast (api.ts)
      .catch(() => setHasError(true));
  };

  useEffect(loadFirstPage, []);

  const loadMore = () => {
    setIsLoadingMore(true);
    fetchPublishers(next)
      .then((page) => {
        setPublishers((current) => [...(current ?? []), ...page.publishers]);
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
        <span>Nhà xuất bản</span>
      </nav>
      <h1 className="text-xl font-bold uppercase md:text-[28px]">
        Nhà xuất bản
      </h1>

      {hasError ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <p className="text-base font-medium text-foreground/60 md:text-lg">
            Không tải được danh sách nhà xuất bản.
          </p>
          <Button
            type="button"
            onClick={() => {
              setHasError(false);
              loadFirstPage();
            }}
            className="h-11 rounded-[10px] px-10 text-base font-bold"
          >
            Thử lại
          </Button>
        </div>
      ) : publishers === null ? (
        <div className="grid animate-pulse grid-cols-2 gap-4 sm:grid-cols-4 md:gap-6 lg:grid-cols-5">
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="h-48 rounded-2xl bg-white/70" />
          ))}
        </div>
      ) : publishers.length === 0 ? (
        <p className="rounded-2xl bg-white px-4 py-12 text-center text-base font-medium text-foreground/60 md:rounded-[20px] md:text-lg">
          Chưa có nhà xuất bản nào.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 md:gap-6 lg:grid-cols-5">
            {publishers.map((publisher) => (
              <PublisherTile key={publisher.id} publisher={publisher} />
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
