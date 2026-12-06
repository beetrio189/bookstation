export const COVER_TICKET_TTL_SECONDS = 60 * 60;
export const coverTicketKey = (publicId: string) => `cover:${publicId}`;

const COVER_FOLDER = 'bookstation/covers';
export const COVER_PUBLIC_ID_PATTERN =
  /^bookstation\/covers\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const coverPublicId = (id: string) => `${COVER_FOLDER}/${id}`;

// Logo, banner trang NXB: vé logo:<id> / banner:<id> → publishers.id, sống 1 giờ như ảnh bìa
export const logoTicketKey = (publicId: string) => `logo:${publicId}`;
export const LOGO_PUBLIC_ID_PATTERN =
  /^bookstation\/publisher-logos\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const logoPublicId = (id: string) => `bookstation/publisher-logos/${id}`;

export const bannerTicketKey = (publicId: string) => `banner:${publicId}`;
export const BANNER_PUBLIC_ID_PATTERN =
  /^bookstation\/publisher-banners\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const bannerPublicId = (id: string) =>
  `bookstation/publisher-banners/${id}`;
