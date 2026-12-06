import { api } from "@/lib/api";
import { type Contributor, coverUrl } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { normalizeName } from "@/lib/moderators";
import { MOCK_BOOKS, MOCK_PUBLISHERS } from "@/lib/reader-mock";

// Dữ liệu cho khu độc giả. Backend bỏ trường null nên trường có thể thiếu là tùy chọn.

export interface BookSummary {
  id: string;
  slug: string;
  title: string;
  // Tên tác giả lấy từ books.contributors
  authors: string[];
  coverUrl?: string;
  // Chưa ai đánh giá thì 0 (hoặc không có ở dữ liệu mock); FE dựa vào ratingCount
  ratingAvg?: number;
  ratingCount: number;
  // Trung bình Bayes dùng xếp "Đánh giá cao nhất", hiện trong tooltip điểm
  ratingScore?: number;
}

export interface PublisherSummary {
  id: string;
  slug: string;
  publisherName: string;
  logoUrl?: string;
}

export interface SurveySummary {
  id: string;
  title: string;
  description?: string;
  endsAt: string;
  publisher: PublisherSummary;
}

export interface Genre {
  id: string;
  slug: string;
  name: string;
}

export interface SearchResult {
  books: BookSummary[];
  publishers: PublisherSummary[];
}

const SEARCH_BOOK_LIMIT = 5;
const SEARCH_PUBLISHER_LIMIT = 3;

// Tìm trong dữ liệu mock khi chưa gọi được API: không dấu, không phân biệt hoa thường
function searchMock(keyword: string): SearchResult {
  const q = normalizeName(keyword);

  return {
    books: MOCK_BOOKS.filter((book) =>
      normalizeName(book.title).includes(q),
    ).slice(0, SEARCH_BOOK_LIMIT),
    publishers: MOCK_PUBLISHERS.filter((publisher) =>
      normalizeName(publisher.publisherName).includes(q),
    ).slice(0, SEARCH_PUBLISHER_LIMIT),
  };
}

/**
 * Tìm sách và nhà xuất bản (không tìm theo tác giả). Gọi GET /api/search;
 * API chưa có hoặc lỗi thì dùng dữ liệu mock, không hiện toast.
 */
export async function searchCatalog(keyword: string): Promise<SearchResult> {
  try {
    const result = await api<Partial<SearchResult>>(
      `/search?q=${encodeURIComponent(keyword)}`,
      { silent: true },
    );

    return { books: result.books ?? [], publishers: result.publishers ?? [] };
  } catch {
    return searchMock(keyword);
  }
}

// Số ngày còn lại của khảo sát, làm tròn lên ("Còn 1 ngày" khi chỉ còn vài giờ)
export const daysLeft = (endsAt: string) =>
  Math.max(0, Math.ceil((Date.parse(endsAt) - Date.now()) / 86_400_000));

// Một cuốn trong GET /api/books/newest và /top-rated (BE bỏ trường null)
export interface BookListItem extends BookSummary {
  publisherName: string;
  // 300 ký tự đầu của mô tả; sách không có mô tả thì không có
  description?: string;
}

// Vị trí cuốn cuối trang trước (ngày QĐXB, id), BE trả ở `next`
export interface NewestBooksPosition {
  afterDate: string;
  afterId: string;
}

export interface BookPage<Position> {
  books: BookListItem[];
  // Không có là đã hết sách
  next?: Position;
}

// Một cuốn như BE trả (ảnh bìa là public_id)
interface BookListItemResponse {
  id: string;
  slug: string;
  title: string;
  description?: string;
  coverPublicId?: string;
  authors: string[];
  publisherName: string;
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
}

const toBookListItem = ({
  coverPublicId,
  ...book
}: BookListItemResponse): BookListItem => ({
  ...book,
  coverUrl: coverUrl(coverPublicId, "card"),
});

/** Sách mới nhất theo ngày quyết định xuất bản, mỗi lần 10 cuốn; after = `next` của lần trước */
export async function fetchNewestBooks(
  after?: NewestBooksPosition,
): Promise<BookPage<NewestBooksPosition>> {
  const query = after ? `?${new URLSearchParams({ ...after }).toString()}` : "";
  const { items, next } = await api<{
    items: BookListItemResponse[];
    next?: NewestBooksPosition;
  }>(`/books/newest${query}`);

  return { books: items.map(toBookListItem), next };
}

// Vị trí cuốn cuối trang trước (điểm Bayes dạng "x.xx", số đánh giá, id), BE trả ở `next`
export interface TopRatedBooksPosition {
  afterScore: string;
  afterCount: number;
  afterId: string;
}

/**
 * Sách đánh giá cao nhất theo điểm Bayes (cùng điểm thì nhiều đánh giá hơn trước),
 * mỗi lần 10 cuốn; after = `next` của lần trước. Sách chưa có đánh giá nằm cuối.
 */
export async function fetchTopRatedBooks(
  after?: TopRatedBooksPosition,
): Promise<BookPage<TopRatedBooksPosition>> {
  const query = after
    ? `?${new URLSearchParams({ ...after, afterCount: String(after.afterCount) }).toString()}`
    : "";
  const { items, next } = await api<{
    items: BookListItemResponse[];
    next?: TopRatedBooksPosition;
  }>(`/books/top-rated${query}`);

  return { books: items.map(toBookListItem), next };
}

export interface FeaturedPublisher {
  publisher: Pick<
    PublisherSummary,
    "id" | "slug" | "publisherName" | "logoUrl"
  >;
  books: BookSummary[];
}

/**
 * Hàng "Sách mới từ NXB …" (GET /api/publishers/featured): một NXB bốc thăm theo trọng số
 * gói, kèm 7 sách mới nhất. Không NXB nào đủ điều kiện thì BE trả {} → null (ẩn hàng).
 */
export async function fetchFeaturedPublisher(): Promise<FeaturedPublisher | null> {
  const { publisher, books } = await api<{
    publisher?: {
      id: string;
      slug: string;
      name: string;
      logoPublicId?: string;
    };
    books?: {
      id: string;
      slug: string;
      title: string;
      coverPublicId?: string;
      authors: string[];
      ratingAvg: number;
      ratingCount: number;
      ratingScore: number;
    }[];
  }>("/publishers/featured");

  if (!publisher || !books) {
    return null;
  }

  return {
    publisher: {
      id: publisher.id,
      slug: publisher.slug,
      publisherName: publisher.name,
      logoUrl: imageUrl(publisher.logoPublicId, "logoSmall"),
    },
    books: books.map(({ coverPublicId, ...book }) => ({
      ...book,
      coverUrl: coverUrl(coverPublicId, "card"),
    })),
  };
}

// Vị trí khảo sát cuối trang trước (ends_at đủ micro giây, id), BE trả ở `next`
export interface OpenSurveysPosition {
  afterEndsAt: string;
  afterId: string;
}

/**
 * Khảo sát đang mở (GET /api/surveys): mỗi lần 10 khảo sát đang chạy, sắp hết hạn
 * trước; after = `next` của lần trước. BE đã bỏ khảo sát bị ẩn và của NXB bị đình chỉ.
 * Trang chủ dùng trang đầu, chỉ hiện 3.
 */
export async function fetchOpenSurveys(
  after?: OpenSurveysPosition,
): Promise<{ surveys: SurveySummary[]; next?: OpenSurveysPosition }> {
  const query = after ? `?${new URLSearchParams({ ...after }).toString()}` : "";
  const { items, next } = await api<{
    items: {
      id: string;
      title: string;
      description?: string;
      endsAt: string;
      publisher: {
        id: string;
        slug: string;
        name: string;
        logoPublicId?: string;
      };
    }[];
    next?: OpenSurveysPosition;
  }>(`/surveys${query}`);

  return {
    surveys: items.map(({ publisher, ...survey }) => ({
      id: survey.id,
      title: survey.title,
      description: survey.description,
      endsAt: survey.endsAt,
      publisher: {
        id: publisher.id,
        slug: publisher.slug,
        publisherName: publisher.name,
        logoUrl: imageUrl(publisher.logoPublicId, "logoSmall"),
      },
    })),
    next,
  };
}

// GET /api/books/:slug (BE bỏ trường null: không có bìa / mô tả / logo thì thiếu trường)
export interface BookDetail {
  id: string;
  slug: string;
  title: string;
  description?: string;
  coverUrl?: string;
  contributors: Contributor[];
  // YYYY-MM-DD
  publishingDecisionDate: string;
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
  publisher: { name: string; slug: string };
  genres: { name: string; slug: string }[];
}

/**
 * Chi tiết sách cho độc giả. BE trả Cache-Control: no-cache + ETag nên trình duyệt
 * tự hỏi lại, sách không đổi thì nhận 304. Không có sách → ApiError 404.
 */
export async function fetchBookDetail(slug: string): Promise<BookDetail> {
  const { coverPublicId, publisher, ...book } = await api<
    Omit<BookDetail, "coverUrl" | "publisher"> & {
      coverPublicId?: string;
      // BE trả cả logo nhưng trang chi tiết không hiện logo
      publisher: { name: string; slug: string; logoPublicId?: string };
    }
  >(`/books/${encodeURIComponent(slug)}`);

  return {
    ...book,
    coverUrl: coverUrl(coverPublicId, "detail"),
    publisher: { name: publisher.name, slug: publisher.slug },
  };
}
