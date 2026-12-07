import type { AccountStatus } from "@/lib/publishers";

// Khu quản trị quản lý độc giả (API /admin/readers). BE bỏ trường null.

export interface ReaderListItem {
  // users.id
  id: string;
  name: string;
  // Email nhận thông báo (không phải email đăng nhập)
  notificationEmail: string;
  notificationEmailVerified: boolean;
  avatarPublicId?: string;
  status: AccountStatus;
  createdAt: string;
}

export interface ReaderPage {
  items: ReaderListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ReaderDetail extends ReaderListItem {
  bio?: string;
  reviewCount: number;
  providers: { provider: "local" | "google"; verified: boolean }[];
  updatedAt: string;
}

// "Mật khẩu · Google"
export const LOGIN_METHOD_LABELS = {
  local: "Mật khẩu",
  google: "Google",
} as const;
