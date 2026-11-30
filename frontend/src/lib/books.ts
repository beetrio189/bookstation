import { api } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";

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

// Khớp POST /api/publisher/books/cover-upload
interface CoverUploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  allowedFormats: string;
  transformation: string;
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

export class CoverUploadError extends Error {}

/**
 * Xin chữ ký ở BE rồi upload thẳng file lên Cloudinary; trả public_id để gửi kèm khi lưu sách.
 * Lỗi lấy chữ ký (429, mất mạng…) là ApiError, api() đã hiện toast;
 * Cloudinary từ chối (quá 10 MB, không phải ảnh, sai định dạng) là CoverUploadError.
 */
export async function uploadCover(file: File): Promise<string> {
  const sig = await api<CoverUploadSignature>("/publisher/books/cover-upload", {
    method: "POST",
    auth: true,
  });
  const form = new FormData();

  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("public_id", sig.publicId);
  form.append("allowed_formats", sig.allowedFormats);
  form.append("transformation", sig.transformation);

  let response: Response;

  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
      { method: "POST", body: form },
    );
  } catch {
    throw new CoverUploadError(
      "Không tải được ảnh lên, vui lòng kiểm tra mạng và thử lại",
    );
  }

  if (!response.ok) {
    throw new CoverUploadError(
      "Ảnh không hợp lệ hoặc quá 10 MB, hãy chọn ảnh khác",
    );
  }

  return sig.publicId;
}

// Ngày quyết định xuất bản: BE nhận YYYY-MM-DD, ô nhập hiện dd/mm/yyyy

/** Gõ số thì tự chèn dấu "/": "15062023" → "15/06/2023" */
export const formatDateInput = (text: string) => {
  const digits = text.replace(/\D/g, "").slice(0, 8);

  return [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)]
    .filter(Boolean)
    .join("/");
};

/** "2023-06-15" → "15/06/2023" */
export const toDisplayDate = (isoDate: string) =>
  isoDate.split("-").reverse().join("/");

/** "15/06/2023" → "2023-06-15"; sai dạng hoặc ngày không có thật (30/02) → null */
export const toIsoDate = (displayDate: string) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(displayDate);

  if (!match) {
    return null;
  }

  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  const isoDate = `${year}-${month}-${day}`;

  return Number(year) >= 1 && date.toISOString().slice(0, 10) === isoDate
    ? isoDate
    : null;
};

/** Hôm nay theo giờ Việt Nam, dạng YYYY-MM-DD (so chuỗi được), giống BE */
export const todayInVietnam = () =>
  new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" });
