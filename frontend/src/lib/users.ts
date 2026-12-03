import { api } from "@/lib/api";

// Khớp GET /api/users/:id (backend bỏ trường null)
export interface ReaderProfile {
  id: string;
  name: string;
  avatarPublicId?: string;
  bio?: string;
  // Đếm hết: cả đánh giá chỉ có sao, cả trên sách không xem được
  reviewCount: number;
  createdAt: string;
}

export interface ReaderReview {
  id: string;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
  book: {
    title: string;
    slug: string;
    coverPublicId?: string;
    authors: string[];
    // false: sách bị ẩn hoặc NXB bị đình chỉ, không cho bấm vào sách
    canOpenBook: boolean;
  };
}

export interface ReaderReviewPage {
  reviews: ReaderReview[];
  // Không có là đã hết
  next?: { afterId: string };
}

export const fetchReaderProfile = (id: string) =>
  api<ReaderProfile>(`/users/${encodeURIComponent(id)}`);

// 10 đánh giá mỗi lần, mới nhất trước; afterId = `next` của lần trước
export async function fetchReaderReviews(
  id: string,
  afterId?: string,
): Promise<ReaderReviewPage> {
  const query = afterId ? `?${new URLSearchParams({ afterId })}` : "";
  const { reviews, next } = await api<Partial<ReaderReviewPage>>(
    `/users/${encodeURIComponent(id)}/reviews${query}`,
  );

  return { reviews: reviews ?? [], next };
}
