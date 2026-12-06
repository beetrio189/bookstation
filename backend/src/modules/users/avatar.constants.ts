// Vé ảnh đại diện: API cấp chữ ký lưu avatar:{publicId} = userId, sống 1 giờ
export const AVATAR_TICKET_TTL_SECONDS = 60 * 60;
export const avatarTicketKey = (publicId: string) => `avatar:${publicId}`;

export const avatarPublicId = (id: string) => `bookstation/avatars/${id}`;
export const AVATAR_PUBLIC_ID_PATTERN =
  /^bookstation\/avatars\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
