import { api } from "@/lib/api";

// Từ ngữ cấm trong lời bình (/api/admin/banned-words), chỉ KDV
export interface BannedWordItem {
  id: string;
  word: string;
  createdAt: string;
}

export interface BannedWordPage {
  items: BannedWordItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface BannedWordsPreview {
  validWords: string[];
  // Từ lặp trong file vẫn có một lần ở validWords
  invalidWords: {
    word: string;
    reason: "in_file" | "in_database" | "too_long";
  }[];
}

// Khớp backend/src/modules/banned-words/banned-words.constants.ts
export const BANNED_WORDS_FILE_MAX_BYTES = 1024 * 1024;

// Đọc file Excel, cho biết từ nào hợp lệ, từ nào không; chưa lưu gì
export function previewBannedWords(file: File) {
  const body = new FormData();
  body.append("file", file);

  return api<BannedWordsPreview>("/admin/banned-words/preview", {
    method: "POST",
    auth: true,
    body,
  });
}

export const createBannedWords = (words: string[]) =>
  api<{ added: number }>("/admin/banned-words", {
    method: "POST",
    auth: true,
    body: { words },
  });

export const deleteBannedWord = (id: string) =>
  api(`/admin/banned-words/${id}`, { method: "DELETE", auth: true });
