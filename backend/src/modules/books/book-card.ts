import { Book, ContributorRole } from './entities/book.entity';

/** Thẻ sách ở trang độc giả (hàng sách trang chủ, "Sách mới từ NXB …") */
export interface BookCard {
  id: string;
  slug: string;
  title: string;
  coverPublicId: string | null;
  authors: string[];
  ratingAvg: number | null;
  ratingCount: number;
}

/** Cột của Book cần để dựng thẻ sách */
export const BOOK_CARD_COLUMNS = [
  'id',
  'slug',
  'title',
  'coverPublicId',
  'contributors',
  'ratingAvg',
  'ratingCount',
] as const;

/** authors = tên những người đóng góp có vai trò tác giả */
export const toBookCard = (
  book: Pick<Book, (typeof BOOK_CARD_COLUMNS)[number]>,
): BookCard => ({
  id: book.id,
  slug: book.slug,
  title: book.title,
  coverPublicId: book.coverPublicId,
  authors: book.contributors
    .filter((contributor) => contributor.role === ContributorRole.AUTHOR)
    .map((contributor) => contributor.name),
  ratingAvg: book.ratingAvg,
  ratingCount: book.ratingCount,
});
