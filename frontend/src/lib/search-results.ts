import { api } from "@/lib/api";
import { coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import type { PublisherCard } from "@/lib/publisher-page";
import type { BookListItem } from "@/lib/reader";

// Trang kết quả tìm kiếm (GET /api/search/books, /search/publishers). BE bỏ trường null.

// Vị trí dòng cuối trang trước; BE trả ở `next`, FE gửi lại nguyên như vậy
export type SearchPosition =
  | { afterText: string; afterId: string }
  | { afterScore: string; afterCount: number; afterId: string };

const queryOf = (keyword: string, after?: SearchPosition) => {
  const params = new URLSearchParams({ q: keyword });

  for (const [key, value] of Object.entries(after ?? {})) {
    params.set(key, String(value));
  }

  return params.toString();
};

/** Tab Sách: 10 cuốn mỗi lần, khớp nhất trước; after = `next` của lần trước */
export async function searchBooks(
  keyword: string,
  after?: SearchPosition,
): Promise<{ books: BookListItem[]; next?: SearchPosition }> {
  const { items, next } = await api<{
    items: (Omit<BookListItem, "coverUrl"> & { coverPublicId?: string })[];
    next?: SearchPosition;
  }>(`/search/books?${queryOf(keyword, after)}`);

  return {
    books: items.map(({ coverPublicId, ...book }) => ({
      ...book,
      coverUrl: coverUrl(coverPublicId, "card"),
    })),
    next,
  };
}

/** Tab Nhà xuất bản: 20 NXB mỗi lần (kể cả NXB chưa có sách) */
export async function searchPublishers(
  keyword: string,
  after?: SearchPosition,
): Promise<{ publishers: PublisherCard[]; next?: SearchPosition }> {
  const { items, next } = await api<{
    items: {
      id: string;
      slug: string;
      name: string;
      logoPublicId?: string;
      bookCount: number;
      ratingCount: number;
    }[];
    next?: SearchPosition;
  }>(`/search/publishers?${queryOf(keyword, after)}`);

  return {
    publishers: items.map((item) => ({
      id: item.id,
      slug: item.slug,
      publisherName: item.name,
      logoUrl: imageUrl(item.logoPublicId, "logoLarge"),
      bookCount: item.bookCount,
      ratingCount: item.ratingCount,
    })),
    next,
  };
}
