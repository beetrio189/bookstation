import { imageUrl } from "@/lib/cloudinary";
import { uploadImage } from "@/lib/image-upload";

export type ContributorRole =
  "author" | "translator" | "editor" | "illustrator";

export interface Contributor {
  name: string;
  role: ContributorRole;
}

export interface GenreRef {
  id: string;
  name: string;
}

// Khớp GET /api/publisher/books (backend bỏ trường null)
export interface PublisherBookItem {
  id: string;
  title: string;
  slug: string;
  coverPublicId?: string;
  contributors: Contributor[];
  genres: GenreRef[];
  // hidden: biên tập viên đã ẩn, độc giả không xem được
  status: "active" | "hidden";
  ratingAvg?: number;
  ratingCount: number;
  createdAt: string;
}

export interface PublisherBookPage {
  items: PublisherBookItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// Khớp GET /api/publisher/books/:id
export interface PublisherBookDetail extends PublisherBookItem {
  description?: string;
  // YYYY-MM-DD
  publishingDecisionDate: string;
  updatedAt: string;
}

// Khớp backend/src/modules/publishers/dto/book-fields.ts
export const BOOK_TITLE_MAX_LENGTH = 500;
export const BOOK_DESCRIPTION_MAX_LENGTH = 5000;
export const CONTRIBUTOR_NAME_MAX_LENGTH = 200;
export const CONTRIBUTORS_MAX = 20;
export const BOOK_GENRES_MAX = 10;
export const NOTE_MAX_LENGTH = 1000;
// Giá trị lọc "Chưa phân loại" của GET /publisher/books?genres=
export const UNCATEGORIZED = "none";

export const CONTRIBUTOR_ROLES: { value: ContributorRole; label: string }[] = [
  { value: "author", label: "Tác giả" },
  { value: "translator", label: "Dịch giả" },
  { value: "editor", label: "Biên tập" },
  { value: "illustrator", label: "Minh họa" },
];

// Hậu tố sau tên người không phải tác giả: "Lê Chu Cầu (dịch)"
const ROLE_SUFFIX: Record<ContributorRole, string> = {
  author: "",
  translator: " (dịch)",
  editor: " (biên tập)",
  illustrator: " (minh họa)",
};

// Tác giả trước, người đóng góp khác sau, ngăn bằng " · "
export const contributorLine = (contributors: Contributor[]) =>
  [
    ...contributors.filter((c) => c.role === "author"),
    ...contributors.filter((c) => c.role !== "author"),
  ]
    .map((c) => c.name + ROLE_SUFFIX[c.role])
    .join(" · ");

// Mã lỗi backend (backend/src/utils/errors/errors.ts)
export const BOOK_ERROR_CODES = {
  NOTHING_TO_UPDATE: 1007,
  BOOK_LIMIT_REACHED: 5000,
  GENRE_NOT_FOUND: 5001,
  INVALID_COVER: 5002,
  BOOK_HIDDEN: 5005,
} as const;

const COVER_SIZES = {
  thumb: "coverThumb",
  card: "coverCard",
  detail: "coverDetail",
} as const;

// Bìa mặc định cho sách chưa có ảnh bìa hoặc ảnh lỗi (200×300)
export const DEFAULT_COVER_URL = "/images/default-cover.png";

export const coverUrl = (
  publicId: string | undefined,
  size: keyof typeof COVER_SIZES,
) => imageUrl(publicId, COVER_SIZES[size]);

// Ảnh bìa: trả public_id để gửi kèm khi lưu sách
export const uploadCover = (file: File) =>
  uploadImage("/publisher/books/cover-upload", file);

/** "2023-06-15" → "15/06/2023" */
export const toDisplayDate = (isoDate: string) =>
  isoDate.split("-").reverse().join("/");

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD (so chuỗi được), giống BE */
export const todayInVietnam = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
