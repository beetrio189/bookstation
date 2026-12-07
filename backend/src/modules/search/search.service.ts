import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { Contributor, ContributorRole } from '../books/entities/book.entity';
import { SearchQuery } from './dto/search.query';
import { SearchResultsQuery } from './dto/search-results.query';
import { escapeLike } from '../../utils/escape-like';
import { isPrefixSearch } from './search-mode';

const SUGGEST_BOOKS = 5;
const SUGGEST_PUBLISHERS = 3;
const BOOKS_PAGE_SIZE = 10;
const PUBLISHERS_PAGE_SIZE = 20;

interface BookRow {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverPublicId: string | null;
  contributors: Contributor[];
  publisherName: string;
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
  searchText: string;
  score: string | null;
}

interface PublisherRow {
  id: string;
  slug: string;
  name: string;
  logoPublicId: string | null;
  bookCount: number;
  ratingCount: number;
  searchText: string;
  score: string | null;
}

export interface SearchBook {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  coverPublicId: string | null;
  authors: string[];
  publisherName: string;
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
}

export interface SearchPublisher {
  id: string;
  slug: string;
  name: string;
  logoPublicId: string | null;
  bookCount?: number;
  ratingCount?: number;
}

export type SearchPosition =
  | { afterText: string; afterId: string }
  | { afterScore: string; afterCount: number; afterId: string };

export interface SearchPage<T> {
  items: T[];
  next?: SearchPosition;
}

const authorsOf = (contributors: Contributor[]) =>
  contributors
    .filter((contributor) => contributor.role === ContributorRole.AUTHOR)
    .map((contributor) => contributor.name);

/**
 * Tìm sách (theo tên + tên người đóng góp) và NXB (theo tên) trên cột search_text
 * (chữ thường, không dấu); từ khóa chuẩn hóa y như vậy ngay trong SQL. Bỏ sách bị ẩn
 * và NXB bị đình chỉ (bị khóa vẫn hiện); NXB chưa có sách vẫn tìm được.
 *  - Từ khóa 1–2 ký tự: tiền tố của cả search_text, LIKE 'ab%' sắp
 *    ORDER BY search_text USING ~<~ để đọc thẳng trên index text_pattern_ops.
 *  - Từ 3 ký tự: trigram `<%` (word_similarity ≥ 0,6, index GIN), điểm cao trước,
 *    bằng điểm thì nhiều lượt đánh giá trước.
 * SQL thô vì query builder không viết được ORDER BY … USING ~<~.
 */
@Injectable()
export class SearchService {
  constructor(private readonly dataSource: DataSource) {}

  /** Ô gợi ý ở header: 5 sách + 3 NXB, hai câu chạy song song */
  async suggest(
    params: SearchQuery,
  ): Promise<{ books: SearchBook[]; publishers: SearchPublisher[] }> {
    const isPrefix = isPrefixSearch(params.q);
    const keyword = isPrefix ? `${escapeLike(params.q)}%` : params.q;

    const [books, publishers] = await Promise.all([
      this.dataSource.query<BookRow[]>(
        `SELECT b.id, b.slug, b.title, b.cover_public_id AS "coverPublicId",
                b.contributors, p.publisher_name AS "publisherName",
                b.rating_avg::float8 AS "ratingAvg", b.rating_count AS "ratingCount",
                b.rating_score::float8 AS "ratingScore"
         FROM books b
         JOIN publishers p ON p.id = b.publisher_id
         WHERE b.status = $2 AND p.status = $3
           AND ${
             isPrefix
               ? `b.search_text LIKE f_unaccent(lower($1))`
               : `f_unaccent(lower($1)) <% b.search_text`
           }
         ORDER BY ${
           isPrefix
             ? `b.search_text USING ~<~, b.id`
             : `word_similarity(f_unaccent(lower($1)), b.search_text) DESC, b.rating_count DESC, b.id DESC`
         }
         LIMIT ${SUGGEST_BOOKS}`,
        [keyword, BookStatus.ACTIVE, PublisherStatus.ACTIVE],
      ),
      this.dataSource.query<PublisherRow[]>(
        `SELECT p.id, p.slug, p.publisher_name AS name, p.logo_public_id AS "logoPublicId"
         FROM publishers p
         WHERE p.status = $2
           AND ${
             isPrefix
               ? `p.search_text LIKE f_unaccent(lower($1))`
               : `f_unaccent(lower($1)) <% p.search_text`
           }
         ORDER BY ${
           isPrefix
             ? `p.search_text USING ~<~, p.id`
             : `word_similarity(f_unaccent(lower($1)), p.search_text) DESC, p.rating_count DESC, p.id DESC`
         }
         LIMIT ${SUGGEST_PUBLISHERS}`,
        [keyword, PublisherStatus.ACTIVE],
      ),
    ]);

    return {
      books: books.map((book) => ({
        id: book.id,
        slug: book.slug,
        title: book.title,
        coverPublicId: book.coverPublicId,
        authors: authorsOf(book.contributors),
        publisherName: book.publisherName,
        ratingAvg: book.ratingAvg,
        ratingCount: book.ratingCount,
        ratingScore: book.ratingScore,
      })),
      publishers: publishers.map((publisher) => ({
        id: publisher.id,
        slug: publisher.slug,
        name: publisher.name,
        logoPublicId: publisher.logoPublicId,
      })),
    };
  }

  /**
   * Tab Sách ở trang kết quả: 10 cuốn mỗi lần (lấy 11 để biết còn trang sau). Con trỏ
   * tiền tố (search_text, id) so bằng ~>=~ / ~>~ cho khớp thứ tự index (index bắt đầu
   * đọc ngay từ vị trí con trỏ); con trỏ trigram
   * (điểm, rating_count, id), điểm ép về real để so real với real.
   */
  async books(params: SearchResultsQuery): Promise<SearchPage<SearchBook>> {
    const isPrefix = isPrefixSearch(params.q);
    const rows = await this.dataSource.query<BookRow[]>(
      `SELECT b.id, b.slug, b.title, left(b.description, 300) AS description,
              b.cover_public_id AS "coverPublicId", b.contributors,
              p.publisher_name AS "publisherName",
              b.rating_avg::float8 AS "ratingAvg", b.rating_count AS "ratingCount",
              b.rating_score::float8 AS "ratingScore",
              b.search_text AS "searchText",
              ${isPrefix ? 'NULL' : 'word_similarity(f_unaccent(lower($1)), b.search_text)::text'} AS score
       FROM books b
       JOIN publishers p ON p.id = b.publisher_id
       WHERE b.status = $2 AND p.status = $3
         AND ${
           isPrefix
             ? `b.search_text LIKE f_unaccent(lower($1))
                AND ($4::text IS NULL
                     OR (b.search_text ~>=~ $4::text
                         AND (b.search_text ~>~ $4::text OR b.id > $5::uuid)))`
             : `f_unaccent(lower($1)) <% b.search_text
                AND ($4::text IS NULL
                     OR (word_similarity(f_unaccent(lower($1)), b.search_text), b.rating_count, b.id)
                        < (CAST($4 AS real), $5::int, $6::uuid))`
         }
       ORDER BY ${
         isPrefix
           ? `b.search_text USING ~<~, b.id`
           : `word_similarity(f_unaccent(lower($1)), b.search_text) DESC, b.rating_count DESC, b.id DESC`
       }
       LIMIT ${BOOKS_PAGE_SIZE + 1}`,
      isPrefix
        ? [
            `${escapeLike(params.q)}%`,
            BookStatus.ACTIVE,
            PublisherStatus.ACTIVE,
            params.afterText ?? null,
            params.afterId ?? null,
          ]
        : [
            params.q,
            BookStatus.ACTIVE,
            PublisherStatus.ACTIVE,
            params.afterScore ?? null,
            params.afterCount ?? null,
            params.afterId ?? null,
          ],
    );
    const page = rows.slice(0, BOOKS_PAGE_SIZE);
    const result: SearchPage<SearchBook> = {
      items: page.map((book) => ({
        id: book.id,
        slug: book.slug,
        title: book.title,
        description: book.description,
        coverPublicId: book.coverPublicId,
        authors: authorsOf(book.contributors),
        publisherName: book.publisherName,
        ratingAvg: book.ratingAvg,
        ratingCount: book.ratingCount,
        ratingScore: book.ratingScore,
      })),
    };

    if (rows.length > BOOKS_PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = isPrefix
        ? { afterText: last.searchText, afterId: last.id }
        : {
            afterScore: last.score!,
            afterCount: last.ratingCount,
            afterId: last.id,
          };
    }

    return result;
  }

  /**
   * Tab Nhà xuất bản ở trang kết quả: 20 NXB mỗi lần (lấy 21), kể cả NXB chưa có sách;
   * bookCount = số sách không bị ẩn, đếm cho từng NXB của trang. Con trỏ như books().
   */
  async publishers(
    params: SearchResultsQuery,
  ): Promise<SearchPage<SearchPublisher>> {
    const isPrefix = isPrefixSearch(params.q);
    const rows = await this.dataSource.query<PublisherRow[]>(
      `SELECT p.id, p.slug, p.publisher_name AS name, p.logo_public_id AS "logoPublicId",
              (SELECT count(*)::int FROM books b WHERE b.publisher_id = p.id AND b.status = $3) AS "bookCount",
              p.rating_count AS "ratingCount",
              p.search_text AS "searchText",
              ${isPrefix ? 'NULL' : 'word_similarity(f_unaccent(lower($1)), p.search_text)::text'} AS score
       FROM publishers p
       WHERE p.status = $2
         AND ${
           isPrefix
             ? `p.search_text LIKE f_unaccent(lower($1))
                AND ($4::text IS NULL
                     OR (p.search_text ~>=~ $4::text
                         AND (p.search_text ~>~ $4::text OR p.id > $5::uuid)))`
             : `f_unaccent(lower($1)) <% p.search_text
                AND ($4::text IS NULL
                     OR (word_similarity(f_unaccent(lower($1)), p.search_text), p.rating_count, p.id)
                        < (CAST($4 AS real), $5::int, $6::uuid))`
         }
       ORDER BY ${
         isPrefix
           ? `p.search_text USING ~<~, p.id`
           : `word_similarity(f_unaccent(lower($1)), p.search_text) DESC, p.rating_count DESC, p.id DESC`
       }
       LIMIT ${PUBLISHERS_PAGE_SIZE + 1}`,
      isPrefix
        ? [
            `${escapeLike(params.q)}%`,
            PublisherStatus.ACTIVE,
            BookStatus.ACTIVE,
            params.afterText ?? null,
            params.afterId ?? null,
          ]
        : [
            params.q,
            PublisherStatus.ACTIVE,
            BookStatus.ACTIVE,
            params.afterScore ?? null,
            params.afterCount ?? null,
            params.afterId ?? null,
          ],
    );
    const page = rows.slice(0, PUBLISHERS_PAGE_SIZE);
    const result: SearchPage<SearchPublisher> = {
      items: page.map((publisher) => ({
        id: publisher.id,
        slug: publisher.slug,
        name: publisher.name,
        logoPublicId: publisher.logoPublicId,
        bookCount: publisher.bookCount,
        ratingCount: publisher.ratingCount,
      })),
    };

    if (rows.length > PUBLISHERS_PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = isPrefix
        ? { afterText: last.searchText, afterId: last.id }
        : {
            afterScore: last.score!,
            afterCount: last.ratingCount,
            afterId: last.id,
          };
    }

    return result;
  }
}
