import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { Genre } from '../genres/entities/genre.entity';
import { Publisher } from '../publishers/entities/publisher.entity';
import { NewestBooksQuery } from './dto/newest-books.query';
import { TopRatedBooksQuery } from './dto/top-rated-books.query';
import { Book, Contributor, ContributorRole } from './entities/book.entity';

const PAGE_SIZE = 10;
const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 255;

export interface BookDetail {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  coverPublicId: string | null;
  contributors: Contributor[];
  publishingDecisionDate: string;
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
  publisher: {
    name: string;
    slug: string;
    logoPublicId: string | null;
  };
  genres: { name: string; slug: string }[];
}

export interface NewestBooksPage {
  items: {
    id: string;
    slug: string;
    title: string;
    description: string | null;
    coverPublicId: string | null;
    authors: string[];
    publisherName: string;
    ratingAvg: number;
    ratingCount: number;
    ratingScore: number;
  }[];
  next?: { afterDate: string; afterId: string };
}

export interface TopRatedBooksPage {
  items: {
    id: string;
    slug: string;
    title: string;
    description: string | null;
    coverPublicId: string | null;
    authors: string[];
    publisherName: string;
    ratingAvg: number;
    ratingCount: number;
    ratingScore: number;
  }[];
  next?: { afterScore: string; afterCount: number; afterId: string };
}

@Injectable()
export class BooksService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Chi tiết sách cho độc giả (công khai). Slug sai dạng thì 404 luôn, không chạm DB.
   * Sách của NXB bị khóa vẫn hiện; sách bị ẩn hoặc NXB bị đình chỉ thì báo BOOK_HIDDEN. Thể loại lấy bằng query thứ hai, xếp theo tên; không có thì [].
   */
  async findBySlug(slug: string): Promise<BookDetail> {
    if (slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const row = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('b.id', 'id')
      .addSelect('b.slug', 'slug')
      .addSelect('b.title', 'title')
      .addSelect('b.description', 'description')
      .addSelect('b.cover_public_id', 'coverPublicId')
      .addSelect('b.contributors', 'contributors')
      .addSelect('b.publishing_decision_date::text', 'publishingDecisionDate')
      .addSelect('b.rating_avg::float8', 'ratingAvg')
      .addSelect('b.rating_count', 'ratingCount')
      .addSelect('b.rating_score::float8', 'ratingScore')
      .addSelect('b.status', 'status')
      .addSelect('p.status', 'publisherStatus')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('p.slug', 'publisherSlug')
      .addSelect('p.logo_public_id', 'publisherLogoPublicId')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .where('b.slug = :slug', { slug })
      .getRawOne<{
        id: string;
        slug: string;
        title: string;
        description: string | null;
        coverPublicId: string | null;
        contributors: Contributor[];
        publishingDecisionDate: string;
        ratingAvg: number;
        ratingCount: number;
        ratingScore: number;
        status: BookStatus;
        publisherStatus: PublisherStatus;
        publisherName: string;
        publisherSlug: string;
        publisherLogoPublicId: string | null;
      }>();

    if (!row) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    if (
      row.status !== BookStatus.ACTIVE ||
      row.publisherStatus !== PublisherStatus.ACTIVE
    ) {
      throw new AppException(ERRORS.BOOK_HIDDEN);
    }

    const genres = await this.dataSource.manager
      .createQueryBuilder(Genre, 'g')
      .select('g.name', 'name')
      .addSelect('g.slug', 'slug')
      .innerJoin('book_genres', 'bg', 'bg.genre_id = g.id')
      .where('bg.book_id = :bookId', { bookId: row.id })
      .orderBy('g.name')
      .getRawMany<{ name: string; slug: string }>();

    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      description: row.description,
      coverPublicId: row.coverPublicId,
      contributors: row.contributors,
      publishingDecisionDate: row.publishingDecisionDate,
      ratingAvg: row.ratingAvg,
      ratingCount: row.ratingCount,
      ratingScore: row.ratingScore,
      publisher: {
        name: row.publisherName,
        slug: row.publisherSlug,
        logoPublicId: row.publisherLogoPublicId,
      },
      genres,
    };
  }

  /**
   * Sách mới nhất theo ngày quyết định xuất bản (index (publishing_decision_date DESC,
   * id DESC)), kể cả sách của NXB bị khóa; bỏ sách bị ẩn và sách của NXB bị đình chỉ. Phân trang keyset: lấy dư 1 cuốn để biết còn
   * trang sau không; trang sau là các cuốn đứng sau (ngày, id) của cuốn cuối.
   */
  async newest(params: NewestBooksQuery): Promise<NewestBooksPage> {
    const query = this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('b.id', 'id')
      .addSelect('b.slug', 'slug')
      .addSelect('b.title', 'title')
      .addSelect('left(b.description, 300)', 'description')
      .addSelect('b.cover_public_id', 'coverPublicId')
      .addSelect('b.contributors', 'contributors')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('b.rating_avg::float8', 'ratingAvg')
      .addSelect('b.rating_count', 'ratingCount')
      .addSelect('b.rating_score::float8', 'ratingScore')
      .addSelect('b.publishing_decision_date::text', 'publishingDecisionDate')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .where('b.status = :bookStatus', { bookStatus: BookStatus.ACTIVE })
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .orderBy('b.publishing_decision_date', 'DESC')
      .addOrderBy('b.id', 'DESC')
      .limit(PAGE_SIZE + 1);

    if (params.afterDate && params.afterId) {
      query.andWhere(
        '(b.publishing_decision_date, b.id) < (:afterDate, :afterId)',
        { afterDate: params.afterDate, afterId: params.afterId },
      );
    }

    const books = await query.getRawMany<{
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
      publishingDecisionDate: string;
    }>();
    const page = books.slice(0, PAGE_SIZE);
    const result: NewestBooksPage = {
      items: page.map((book) => ({
        id: book.id,
        slug: book.slug,
        title: book.title,
        description: book.description,
        coverPublicId: book.coverPublicId,
        authors: book.contributors
          .filter((contributor) => contributor.role === ContributorRole.AUTHOR)
          .map((contributor) => contributor.name),
        publisherName: book.publisherName,
        ratingAvg: book.ratingAvg,
        ratingCount: book.ratingCount,
        ratingScore: book.ratingScore,
      })),
    };

    if (books.length > PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = {
        afterDate: last.publishingDecisionDate,
        afterId: last.id,
      };
    }

    return result;
  }

  /**
   * Sách đánh giá cao nhất theo trung bình Bayes rating_score (job hằng tuần tính lại),
   * cùng điểm thì sách nhiều đánh giá hơn trước (index (rating_score DESC, rating_count
   * DESC, id DESC)). Sách chưa có đánh giá (score 0) vẫn lấy, nằm cuối; sách của NXB
   * bị khóa vẫn hiện, bỏ sách bị ẩn và sách của NXB bị đình chỉ. Keyset như newest; rating_score của vị trí trả dạng chuỗi x.xx.
   */
  async topRated(params: TopRatedBooksQuery): Promise<TopRatedBooksPage> {
    const query = this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('b.id', 'id')
      .addSelect('b.slug', 'slug')
      .addSelect('b.title', 'title')
      .addSelect('left(b.description, 300)', 'description')
      .addSelect('b.cover_public_id', 'coverPublicId')
      .addSelect('b.contributors', 'contributors')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('b.rating_avg::float8', 'ratingAvg')
      .addSelect('b.rating_count', 'ratingCount')
      .addSelect('b.rating_score::float8', 'ratingScore')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .where('b.status = :bookStatus', { bookStatus: BookStatus.ACTIVE })
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .orderBy('b.rating_score', 'DESC')
      .addOrderBy('b.rating_count', 'DESC')
      .addOrderBy('b.id', 'DESC')
      .limit(PAGE_SIZE + 1);

    if (
      params.afterScore !== undefined &&
      params.afterCount !== undefined &&
      params.afterId !== undefined
    ) {
      query.andWhere(
        '(b.rating_score, b.rating_count, b.id) < (:afterScore, :afterCount, :afterId)',
        {
          afterScore: params.afterScore,
          afterCount: params.afterCount,
          afterId: params.afterId,
        },
      );
    }

    const books = await query.getRawMany<{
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
    }>();
    const page = books.slice(0, PAGE_SIZE);
    const result: TopRatedBooksPage = {
      items: page.map((book) => ({
        id: book.id,
        slug: book.slug,
        title: book.title,
        description: book.description,
        coverPublicId: book.coverPublicId,
        authors: book.contributors
          .filter((contributor) => contributor.role === ContributorRole.AUTHOR)
          .map((contributor) => contributor.name),
        publisherName: book.publisherName,
        ratingAvg: book.ratingAvg,
        ratingCount: book.ratingCount,
        ratingScore: book.ratingScore,
      })),
    };

    if (books.length > PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = {
        afterScore: last.ratingScore.toFixed(2),
        afterCount: last.ratingCount,
        afterId: last.id,
      };
    }

    return result;
  }
}
