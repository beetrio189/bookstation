import { api } from "@/lib/api";
import { uploadImage } from "@/lib/image-upload";
import type { Role } from "@/lib/session";

// Khớp GET và PUT /api/users/me (backend bỏ trường null)
export interface Me {
  id: string;
  name: string;
  notificationEmail: string;
  avatarPublicId?: string;
  bio?: string;
  role: Role;
}

// Khớp backend/src/modules/users/dto/update-profile.dto.ts
export const NAME_MAX_LENGTH = 100;
export const BIO_MAX_LENGTH = 500;

// Mã lỗi backend (backend/src/utils/errors/errors.ts)
export const INVALID_AVATAR_CODE = 2011;

export const ROLE_NAMES: Record<Role, string> = {
  reader: "Độc giả",
  publisher: "Nhà xuất bản",
  editor: "Biên tập viên",
  admin: "Quản trị viên",
  moderator: "Kiểm duyệt viên",
  sales: "Nhân viên kinh doanh",
};

export const fetchMe = (options?: { silent?: boolean }) =>
  api<Me>("/users/me", { auth: true, ...options });

// Gửi đủ cả ba; bio và avatarPublicId null = xóa
export const updateMe = (input: {
  name: string;
  bio: string | null;
  avatarPublicId: string | null;
}) => api<Me>("/users/me", { method: "PUT", auth: true, body: input });

export const uploadAvatar = (file: File) =>
  uploadImage("/users/me/avatar-upload", file);

// Lưu xong báo cho menu tài khoản đổi tên và ảnh ngay
const ME_CHANGED = "bookstation:me-changed";

export const notifyMeChanged = (me: Me) =>
  window.dispatchEvent(new CustomEvent<Me>(ME_CHANGED, { detail: me }));

export function onMeChanged(listener: (me: Me) => void) {
  const handle = (event: Event) => listener((event as CustomEvent<Me>).detail);

  window.addEventListener(ME_CHANGED, handle);

  return () => window.removeEventListener(ME_CHANGED, handle);
}
