import { api } from "@/lib/api";

// Đánh giá sách (API /books/:bookId/reviews). BE bỏ trường null: không có lời bình
// hay ảnh đại diện thì thiếu trường.

// Mã lỗi backend (backend/src/utils/errors/errors.ts)
export const REVIEW_ALREADY_EXISTS_CODE = 5004;
export const REVIEW_COMMENT_BLOCKED_CODE = 5008;

export const REVIEW_COMMENT_MAX_LENGTH = 5000;

export type ReviewSort = "newest" | "oldest";

export interface BookRating {
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
}

export interface MyReview {
  id: string;
  rating: number;
  comment?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BookReview extends MyReview {
  // Danh sách chỉ có đánh giá có lời bình
  comment: string;
  user: { id: string; name: string; avatarPublicId?: string };
}

export interface BookReviewPage {
  reviews: BookReview[];
  // Không có là đã hết
  next?: { afterId: string };
}

export interface ReviewInput {
  rating: number;
  // Không gửi (hoặc rỗng) = không có lời bình
  comment?: string;
}

/**
 * Đánh giá có lời bình của sách, 10 cái mỗi lần, mới hoặc cũ nhất trước; rating = lọc
 * một số sao (không có = tất cả); afterId = `next` của lần trước.
 */
export async function fetchBookReviews(
  bookId: string,
  params: { sort: ReviewSort; rating?: number; afterId?: string },
): Promise<BookReviewPage> {
  const query = new URLSearchParams({ sort: params.sort });

  if (params.rating) query.set("rating", String(params.rating));
  if (params.afterId) query.set("afterId", params.afterId);

  const { reviews, next } = await api<Partial<BookReviewPage>>(
    `/books/${bookId}/reviews?${query.toString()}`,
  );

  return { reviews: reviews ?? [], next };
}

// Một đánh giá ghim lên đầu trang sách (link ?review= từ khu quản trị), kể cả đánh
// giá chỉ có sao. Không còn hoặc thuộc sách khác → ApiError 404
export const fetchBookReview = (bookId: string, id: string) =>
  api<PinnedReview>(`/books/${bookId}/reviews/${encodeURIComponent(id)}`);

// Một đánh giá bất kỳ (ghim): có thể chỉ có sao
export type PinnedReview = Omit<BookReview, "comment"> & { comment?: string };

// Đánh giá của độc giả đang đăng nhập; chưa đánh giá thì BE trả {} → null
export async function fetchMyReview(bookId: string): Promise<MyReview | null> {
  const review = await api<Partial<MyReview>>(`/books/${bookId}/reviews/me`, {
    auth: true,
  });

  return review.id ? (review as MyReview) : null;
}

// Viết đánh giá; trả kèm điểm mới của sách. Đã có đánh giá → ApiError 409 (5004)
export const createReview = (bookId: string, input: ReviewInput) =>
  api<{ review: MyReview; book: BookRating }>(`/books/${bookId}/reviews`, {
    method: "POST",
    body: input,
    auth: true,
  });

// Sửa (thay cả sao lẫn lời bình); chưa có đánh giá → ApiError 404
export const updateReview = (bookId: string, input: ReviewInput) =>
  api<{ review: MyReview; book: BookRating }>(`/books/${bookId}/reviews/me`, {
    method: "PUT",
    body: input,
    auth: true,
  });

// Xóa đánh giá của mình; không còn đánh giá → ApiError 404
export const deleteReview = (bookId: string) =>
  api<{ book: BookRating }>(`/books/${bookId}/reviews/me`, {
    method: "DELETE",
    auth: true,
  });
