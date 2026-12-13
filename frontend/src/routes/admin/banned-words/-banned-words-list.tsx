import { Search, Upload } from "lucide-react";
import { getRouteApi } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pagination } from "@/components/admin/pagination";
import { actionButton } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { BannedWordItem, BannedWordPage } from "@/lib/banned-words";
import { formatDate, formatNumber } from "@/lib/plans";
import { cn } from "@/lib/utils";
import { DeleteBannedWordDialog } from "./-delete-banned-word-dialog";
import { UploadBannedWordsDialog } from "./-upload-banned-words-dialog";

const route = getRouteApi("/admin/banned-words/");
const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_110px_80px] gap-x-3 sm:grid-cols-[minmax(0,1fr)_200px_110px] sm:gap-x-4";

// Theo Figma "Từ ngữ cấm / Danh sách"
export function BannedWordsList() {
  const { page = 1, q = "" } = route.useSearch();
  const navigate = route.useNavigate();
  const [input, setInput] = useState(q);
  // Gắn kết quả với trang + từ khóa đã gọi: đổi trang thì biết dữ liệu đang hiện đã cũ
  const [result, setResult] = useState<{ key: string; data: BannedWordPage }>();
  const [isUploading, setIsUploading] = useState(false);
  const [deleting, setDeleting] = useState<BannedWordItem | null>(null);
  const key = `${page}|${q}`;

  const load = useCallback(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      ...(q && { q }),
    });

    api<BannedWordPage>(`/admin/banned-words?${params}`, { auth: true })
      .then((data) => setResult({ key: `${page}|${q}`, data }))
      .catch(() => undefined);
  }, [page, q]);

  useEffect(load, [load]);

  // Gõ xong 300ms mới tìm, tìm lại từ trang 1
  useEffect(() => {
    const keyword = input.trim();

    if (keyword === q) {
      return;
    }

    const timer = setTimeout(() => {
      void navigate({ search: { q: keyword || undefined }, replace: true });
    }, SEARCH_DELAY_MS);

    return () => clearTimeout(timer);
  }, [input, q, navigate]);

  const data = result?.data;

  // Trang trên URL vượt quá số trang (vừa xóa bớt, sửa tay URL): về trang cuối
  useEffect(() => {
    if (data && data.total > 0 && page > data.totalPages) {
      void navigate({
        search: (prev) => ({ ...prev, page: data.totalPages }),
        replace: true,
      });
    }
  }, [data, page, navigate]);

  const isStale = result?.key !== key;

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Từ ngữ cấm
      </h1>

      <div className="mt-5 flex flex-col gap-4 sm:mt-7 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
        <label className="flex h-14 w-full min-w-0 items-center gap-3 rounded-[20px] border-2 border-foreground bg-white/60 px-5 focus-within:border-primary sm:max-w-110 sm:flex-1">
          <Search className="size-5.5 shrink-0" />
          <input
            type="search"
            value={input}
            maxLength={100}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Tìm từ..."
            aria-label="Tìm từ ngữ cấm"
            className="w-full bg-transparent text-lg font-medium outline-none placeholder:text-foreground/50"
          />
        </label>
        <Button
          className={cn(actionButton("primary"), "shrink-0")}
          onClick={() => setIsUploading(true)}
        >
          <Upload strokeWidth={2.5} />
          Tải lên Excel
        </Button>
      </div>

      <div
        className={cn(
          "mt-6 overflow-hidden rounded-[20px] bg-white transition-opacity sm:mt-8",
          isStale && data && "opacity-60",
        )}
      >
        <div
          className={cn(
            "h-14 items-center bg-foreground/4 px-5 text-base font-bold text-foreground/60 sm:px-7",
            COLUMNS,
          )}
        >
          <span>Từ</span>
          <span>Ngày thêm</span>
          <span className="sr-only">Thao tác</span>
        </div>

        {!data && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            Đang tải...
          </p>
        )}
        {data?.items.length === 0 && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            {q
              ? "Không tìm thấy từ nào khớp với từ khóa này."
              : "Chưa có từ nào. Tải lên file Excel để bắt đầu."}
          </p>
        )}

        {data?.items.map((item) => (
          <div
            key={item.id}
            className={cn(
              "min-h-19 items-center border-t border-foreground/8 px-5 py-3 sm:px-7",
              COLUMNS,
            )}
          >
            <span className="text-lg font-bold wrap-anywhere">{item.word}</span>
            <span className="text-base font-medium sm:text-lg">
              {formatDate(item.createdAt)}
            </span>
            <button
              type="button"
              onClick={() => setDeleting(item)}
              className="justify-self-end rounded-[10px] border-2 border-[#ff6d6d] px-5 py-1.5 text-base font-bold text-[#ff6d6d] transition-colors hover:bg-[#ff6d6d]/8"
            >
              Xóa
            </button>
          </div>
        ))}
      </div>

      {data && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          totalPages={data.totalPages}
          unit="từ"
          onChange={(next) =>
            void navigate({
              search: (prev) => ({
                ...prev,
                page: next > 1 ? next : undefined,
              }),
            })
          }
        />
      )}

      {isUploading && (
        <UploadBannedWordsDialog
          onClose={() => setIsUploading(false)}
          onSaved={(added) => {
            setIsUploading(false);
            toast.success(
              added > 0
                ? `Đã thêm ${formatNumber(added)} từ`
                : "Các từ này đã có trong danh sách",
            );
            load();
          }}
        />
      )}
      {deleting && (
        <DeleteBannedWordDialog
          item={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            toast.success(`Đã xóa từ "${deleting.word}"`);
            setDeleting(null);
            load();
          }}
        />
      )}
    </>
  );
}
