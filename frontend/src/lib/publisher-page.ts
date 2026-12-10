import { api } from "@/lib/api";
import { coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { uploadImage } from "@/lib/image-upload";
import type { BookListItem } from "@/lib/reader";

// Trang công khai của NXB (D.14) và trang sửa của biên tập viên. BE bỏ trường null.

// Bảng màu nền nhạt cho trang NXB, khớp backend/src/modules/publishers/dto/publisher-profile.dto.ts
export const THEME_COLORS = [
  "#FDECEC",
  "#FFF1E0",
  "#FFF8DC",
  "#EAF7E8",
  "#E3F4F4",
  "#E6F0FB",
  "#EEEAFB",
  "#F3EEE7",
] as const;

export const PUBLISHER_NAME_MAX_LENGTH = 255;
export const PUBLISHER_DESCRIPTION_MAX_LENGTH = 5000;
export const BANNERS_MAX = 5;
// Khung banner cố định (BE cắt c_fill,w_1920,h_700 lúc upload)
export const BANNER_WIDTH = 1920;
export const BANNER_HEIGHT = 700;

// Mã lỗi backend (backend/src/utils/errors/errors.ts)
export const PROFILE_ERROR_CODES = {
  INVALID_LOGO: 3013,
  INVALID_BANNER: 3014,
  PUBLISHER_SLUG_CONFLICT: 3015,
} as const;

// Banner lưu sẵn đúng 1920×700; Strict transformations chặn cả ảnh gốc nên đi qua t_banner
export const bannerUrl = (publicId: string) => imageUrl(publicId, "banner");

// GET /api/publishers/:slug
export interface PublicPublisher {
  id: string;
  slug: string;
  name: string;
  description?: string;
  logoPublicId?: string;
  banners: string[];
  themeColor?: string;
  bookCount: number;
  ratingCount: number;
}

/** Trang NXB cho độc giả. Không có hoặc NXB bị đình chỉ → ApiError 404 */
export const fetchPublicPublisher = (slug: string) =>
  api<PublicPublisher>(`/publishers/${encodeURIComponent(slug)}`, {
    auth: "optional",
  });

export type PublisherBooksSort = "newest" | "oldest" | "top-rated";

export const PUBLISHER_BOOKS_SORTS: {
  value: PublisherBooksSort;
  label: string;
}[] = [
  { value: "newest", label: "Mới nhất" },
  { value: "oldest", label: "Cũ nhất" },
  { value: "top-rated", label: "Đánh giá cao" },
];

// Vị trí cuốn cuối trang trước; BE trả ở `next`, FE gửi lại nguyên như vậy
export type PublisherBooksPosition =
  | { afterDate: string; afterId: string }
  | { afterScore: string; afterCount: number; afterId: string };

/** Tab Sách: 12 cuốn mỗi lần theo cách sắp; after = `next` của lần trước */
export async function fetchPublisherBooks(
  slug: string,
  sort: PublisherBooksSort,
  after?: PublisherBooksPosition,
): Promise<{ books: BookListItem[]; next?: PublisherBooksPosition }> {
  const params = new URLSearchParams({ sort });

  for (const [key, value] of Object.entries(after ?? {})) {
    params.set(key, String(value));
  }

  const { items, next } = await api<{
    items: (Omit<BookListItem, "coverUrl"> & { coverPublicId?: string })[];
    next?: PublisherBooksPosition;
  }>(`/publishers/${encodeURIComponent(slug)}/books?${params.toString()}`);

  return {
    books: items.map(({ coverPublicId, ...book }) => ({
      ...book,
      coverUrl: coverUrl(coverPublicId, "card"),
    })),
    next,
  };
}

// Một NXB trong GET /api/publishers
export interface PublisherCard {
  id: string;
  slug: string;
  publisherName: string;
  logoUrl?: string;
  bookCount: number;
  ratingCount: number;
}

export interface PublishersPosition {
  afterCount: number;
  afterId: string;
}

/**
 * Tất cả NXB (có ít nhất 1 sách đang hiện), nhiều lượt đánh giá trước, 20 NXB mỗi lần;
 * trang chủ dùng trang đầu cho hàng "Nhà xuất bản".
 */
export async function fetchPublishers(
  after?: PublishersPosition,
): Promise<{ publishers: PublisherCard[]; next?: PublishersPosition }> {
  const query = after
    ? `?${new URLSearchParams({ afterCount: String(after.afterCount), afterId: after.afterId }).toString()}`
    : "";
  const { items, next } = await api<{
    items: {
      id: string;
      slug: string;
      name: string;
      logoPublicId?: string;
      bookCount: number;
      ratingCount: number;
    }[];
    next?: PublishersPosition;
  }>(`/publishers${query}`);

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

// GET /api/publisher/profile (chỉ biên tập viên)
export interface PublisherProfile {
  id: string;
  slug: string;
  name: string;
  description?: string;
  logoPublicId?: string;
  banners: string[];
  themeColor?: string;
  status: "active" | "suspended";
}

export const fetchPublisherProfile = () =>
  api<PublisherProfile>("/publisher/profile", { auth: true });

export interface PublisherProfileBody {
  name: string;
  description?: string;
  logoPublicId?: string;
  banners: string[];
  themeColor?: string;
  note?: string;
}

/** PUT gửi đủ trường; BE luôn lưu + ghi log, trả lại như GET */
export const savePublisherProfile = (body: PublisherProfileBody) =>
  api<PublisherProfile>("/publisher/profile", {
    method: "PUT",
    auth: true,
    body,
  });

export const uploadPublisherLogo = (file: File) =>
  uploadImage("/publisher/profile/logo-upload", file);

export const uploadPublisherBanner = (file: File) =>
  uploadImage("/publisher/profile/banner-upload", file);
