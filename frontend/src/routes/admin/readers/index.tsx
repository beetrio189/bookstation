import { createFileRoute } from "@tanstack/react-router";
import type { AccountStatus } from "@/lib/publishers";
import { searchString } from "@/lib/search";
import { ReadersList } from "./-readers-list";

export interface ReadersSearch {
  page?: number;
  q?: string;
  status?: AccountStatus;
}

// Trang, từ khóa và bộ lọc nằm trên URL: bấm Quay lại từ chi tiết vẫn về đúng chỗ
export const Route = createFileRoute("/admin/readers/")({
  validateSearch: (search: Record<string, unknown>): ReadersSearch => {
    const page = Number(search.page);

    return {
      page: Number.isInteger(page) && page > 1 ? page : undefined,
      q: searchString(search.q)?.slice(0, 100),
      status:
        search.status === "active" || search.status === "locked"
          ? search.status
          : undefined,
    };
  },
  head: () => ({ meta: [{ title: "Độc giả | BookStation" }] }),
  component: ReadersList,
});
