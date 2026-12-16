import { createFileRoute } from "@tanstack/react-router";
import { searchString } from "@/lib/search";
import { BannedWordsList } from "./-banned-words-list";

export interface BannedWordsSearch {
  page?: number;
  q?: string;
}

// Chỉ KDV quản lý từ ngữ cấm; trang và từ khóa nằm trên URL
export const Route = createFileRoute("/admin/banned-words/")({
  validateSearch: (search: Record<string, unknown>): BannedWordsSearch => {
    const page = Number(search.page);

    return {
      page: Number.isInteger(page) && page > 1 ? page : undefined,
      q: searchString(search.q)?.slice(0, 100),
    };
  },
  head: () => ({ meta: [{ title: "Từ ngữ cấm | BookStation" }] }),
  component: BannedWordsList,
});
