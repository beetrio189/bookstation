import { ChevronDown, ChevronRight, Search } from "lucide-react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { StatusCell } from "@/components/admin/account-badges";
import { Pagination } from "@/components/admin/pagination";
import { Avatar } from "@/components/avatar";
import { api } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { formatDate } from "@/lib/plans";
import type { AccountStatus } from "@/lib/publishers";
import type { ReaderListItem, ReaderPage } from "@/lib/readers";
import { cn } from "@/lib/utils";

const route = getRouteApi("/admin/readers/");
const PAGE_SIZE = 20;
const SEARCH_DELAY_MS = 300;

// Từ xl là bảng theo Figma; hẹp hơn thì mỗi dòng thành một thẻ
const COLUMNS =
  "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_160px_140px_40px] xl:gap-x-4";

const UNVERIFIED_BADGE =
  "w-fit shrink-0 rounded-full bg-[#ff6d6d]/14 px-3 py-1.5 text-[15px] font-bold text-[#ff6d6d]";

/**
 * Figma "Độc giả / Danh sách": admin và KDV. Tìm theo tên (1–2 ký tự khớp đầu tên, từ 3 ký
 * tự gõ sai một chút vẫn ra), lọc trạng thái tài khoản, 20 độc giả mỗi trang.
 */
export function ReadersList() {
  const { page = 1, q = "", status } = route.useSearch();
  const navigate = route.useNavigate();
  const [input, setInput] = useState(q);
  // Gắn kết quả với bộ lọc đã gọi: đổi trang thì biết dữ liệu đang hiện đã cũ
  const [result, setResult] = useState<{ key: string; data: ReaderPage }>();
  const key = `${page}|${q}|${status ?? ""}`;

  useEffect(() => {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(PAGE_SIZE),
      ...(q && { q }),
      ...(status && { status }),
    });

    api<ReaderPage>(`/admin/readers?${params}`, { auth: true })
      .then((data) => setResult({ key: `${page}|${q}|${status ?? ""}`, data }))
      .catch(() => undefined);
  }, [page, q, status]);

  // Gõ xong 300ms mới tìm, tìm lại từ trang 1
  useEffect(() => {
    const keyword = input.trim();

    if (keyword === q) {
      return;
    }

    const timer = setTimeout(() => {
      void navigate({
        search: (prev) => ({
          ...prev,
          q: keyword || undefined,
          page: undefined,
        }),
        replace: true,
      });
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

  const goToPage = (next: number) => {
    void navigate({
      search: (prev) => ({ ...prev, page: next > 1 ? next : undefined }),
    });
  };

  const isStale = result?.key !== key;

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Độc giả
      </h1>

      <div className="mt-5 flex flex-col gap-4 sm:mt-7 sm:flex-row sm:items-center">
        <label className="flex h-14 w-full min-w-0 items-center gap-3 rounded-[20px] border-2 border-foreground bg-white/60 px-5 focus-within:border-primary sm:max-w-110 sm:flex-1">
          <Search className="size-5.5 shrink-0" />
          <input
            type="search"
            value={input}
            maxLength={100}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Tìm theo tên độc giả..."
            aria-label="Tìm theo tên độc giả"
            className="w-full bg-transparent text-lg font-medium outline-none placeholder:text-foreground/50"
          />
        </label>
        <label className="relative h-14 w-full shrink-0 sm:w-60">
          <span className="sr-only">Lọc trạng thái</span>
          <select
            value={status ?? ""}
            onChange={(event) =>
              void navigate({
                search: (prev) => ({
                  ...prev,
                  status: (event.target.value || undefined) as
                    AccountStatus | undefined,
                  page: undefined,
                }),
              })
            }
            className="size-full appearance-none rounded-[20px] border-2 border-foreground bg-white/60 pr-12 pl-5 text-lg font-medium outline-none focus:border-primary"
          >
            <option value="">Tất cả trạng thái</option>
            <option value="active">Hoạt động</option>
            <option value="locked">Đã khóa</option>
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-5 size-5.5 -translate-y-1/2" />
        </label>
      </div>

      <div
        className={cn(
          "mt-6 overflow-hidden rounded-[20px] bg-white transition-opacity sm:mt-8",
          isStale && data && "opacity-60",
        )}
      >
        <div
          className={cn(
            "hidden h-14 items-center bg-foreground/4 px-7 text-base font-bold text-foreground/60 xl:grid",
            COLUMNS,
          )}
        >
          <span>Độc giả</span>
          <span>Email thông báo</span>
          <span>Trạng thái</span>
          <span>Ngày tạo</span>
        </div>

        {!data && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            Đang tải...
          </p>
        )}
        {data?.items.length === 0 && (
          <p className="px-7 py-6 text-lg font-medium text-foreground/50">
            {q || status
              ? "Không tìm thấy độc giả nào khớp với bộ lọc này."
              : "Chưa có độc giả nào."}
          </p>
        )}

        {data?.items.map((item) => (
          <ReaderRow key={item.id} reader={item} />
        ))}
      </div>

      {data && (
        <Pagination
          page={data.page}
          limit={data.limit}
          total={data.total}
          totalPages={data.totalPages}
          unit="độc giả"
          onChange={goToPage}
        />
      )}
    </>
  );
}

function ReaderRow({ reader }: { reader: ReaderListItem }) {
  const email = (
    <span className="flex min-w-0 flex-wrap items-center gap-2">
      <span className="min-w-0 text-[17px] font-semibold break-all">
        {reader.notificationEmail}
      </span>
      {!reader.notificationEmailVerified && (
        <span className={UNVERIFIED_BADGE}>Chưa xác minh</span>
      )}
    </span>
  );

  return (
    <Link
      to="/admin/readers/$id"
      params={{ id: reader.id }}
      className={cn(
        "flex items-center gap-4 border-t border-foreground/8 px-5 py-4 hover:bg-foreground/3 xl:grid xl:h-19 xl:px-7 xl:py-0",
        COLUMNS,
      )}
    >
      <span className="flex min-w-0 flex-1 items-center gap-3.5">
        <Avatar src={imageUrl(reader.avatarPublicId, "logoSmall")} size={40} />
        <span className="flex min-w-0 flex-col gap-1.5">
          <span className="truncate text-lg font-bold">{reader.name}</span>
          {/* Dạng thẻ: email, trạng thái, ngày tạo xếp dưới tên */}
          <span className="flex flex-col gap-1.5 xl:hidden">
            {email}
            <span className="flex flex-wrap items-center gap-3 text-[15px] font-medium text-foreground/60">
              <StatusCell status={reader.status} />
              {formatDate(reader.createdAt)}
            </span>
          </span>
        </span>
      </span>
      <span className="hidden min-w-0 xl:block">{email}</span>
      <span className="hidden xl:block">
        <StatusCell status={reader.status} />
      </span>
      <span className="hidden text-[17px] font-semibold xl:block">
        {formatDate(reader.createdAt)}
      </span>
      <ChevronRight className="size-5.5 shrink-0" />
    </Link>
  );
}
