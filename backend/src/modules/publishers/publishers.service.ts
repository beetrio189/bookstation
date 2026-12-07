import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import {
  Book,
  Contributor,
  ContributorRole,
} from '../books/entities/book.entity';
import {
  PublisherBooksPageQuery,
  PublisherBooksSort,
} from './dto/publisher-books-page.query';
import { PublishersQuery } from './dto/publishers.query';
import { Publisher } from './entities/publisher.entity';

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 255;
const PAGE_SIZE = 20;
const BOOKS_PAGE_SIZE = 12;

export interface PublicPublisher {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoPublicId: string | null;
  banners: string[];
  themeColor: string | null;
  bookCount: number;
  ratingCount: number;
}

export interface PublishersPage {
  items: {
    id: string;
    slug: string;
    name: string;
    logoPublicId: string | null;
    bookCount: number;
    ratingCount: number;
  }[];
  next?: { afterCount: number; afterId: string };
}

export interface PublisherBooksPage {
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
  next?:
    | { afterDate: string; afterId: string }
    | { afterScore: string; afterCount: number; afterId: string };
}

@Injectable()
export class PublishersService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Trang công khai của NXB. Slug sai dạng thì 404 luôn, không chạm DB; không có hoặc
   * NXB bị đình chỉ thì 404 chung (bị khóa vẫn hiện). bookCount = số sách không bị
   * ẩn; ratingCount = publishers.rating_count (kể cả đánh giá trên sách bị ẩn).
   */
  async findBySlug(slug: string): Promise<PublicPublisher> {
    if (slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const publisher = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .select('p.id', 'id')
      .addSelect('p.slug', 'slug')
      .addSelect('p.publisher_name', 'name')
      .addSelect('p.description', 'description')
      .addSelect('p.logo_public_id', 'logoPublicId')
      .addSelect('p.banners', 'banners')
      .addSelect('p.theme_color', 'themeColor')
      .addSelect(
        '(SELECT count(*)::int FROM books b WHERE b.publisher_id = p.id AND b.status = :bookStatus)',
        'bookCount',
      )
      .addSelect('p.rating_count', 'ratingCount')
      .where('p.slug = :slug', { slug })
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .setParameter('bookStatus', BookStatus.ACTIVE)
      .getRawOne<PublicPublisher>();

    if (!publisher) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return publisher;
  }

  /**
   * Tất cả NXB, nhiều lượt đánh giá trước (index (rating_count DESC, id DESC) WHERE
   * active). Chỉ NXB active, kể cả NXB chưa có sách nào.
   * Keyset: lấy dư 1 để biết còn trang sau không.
   */
  async list(params: PublishersQuery): Promise<PublishersPage> {
    const query = this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .select('p.id', 'id')
      .addSelect('p.slug', 'slug')
      .addSelect('p.publisher_name', 'name')
      .addSelect('p.logo_public_id', 'logoPublicId')
      .addSelect(
        '(SELECT count(*)::int FROM books b WHERE b.publisher_id = p.id AND b.status = :bookStatus)',
        'bookCount',
      )
      .addSelect('p.rating_count', 'ratingCount')
      .where('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .setParameter('bookStatus', BookStatus.ACTIVE)
      .orderBy('p.rating_count', 'DESC')
      .addOrderBy('p.id', 'DESC')
      .limit(PAGE_SIZE + 1);

    if (params.afterCount !== undefined && params.afterId !== undefined) {
      query.andWhere('(p.rating_count, p.id) < (:afterCount, :afterId)', {
        afterCount: params.afterCount,
        afterId: params.afterId,
      });
    }

    const publishers =
      await query.getRawMany<PublishersPage['items'][number]>();
    const page = publishers.slice(0, PAGE_SIZE);
    const result: PublishersPage = { items: page };

    if (publishers.length > PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = { afterCount: last.ratingCount, afterId: last.id };
    }

    return result;
  }

  /**
   * Tab Sách của trang NXB: sách không bị ẩn, một API ba cách sắp. Slug sai dạng →
   * 404 không chạm DB; NXB không có hoặc bị đình chỉ → 404 (bị khóa vẫn hiện).
   * newest/oldest theo ngày QĐXB rồi id (index (publisher_id, publishing_decision_date
   * DESC, id DESC), oldest đọc ngược); top-rated theo rating_score, rating_count, id
   * (index (publisher_id, rating_score DESC, rating_count DESC, id DESC)), sách chưa
   * đánh giá nằm cuối. 12 cuốn mỗi lần (chia đều lưới 2 / 3 / 4 / 6 cột ở FE). Keyset,
   * lấy dư 1 để biết còn trang sau không.
   */
  async books(
    slug: string,
    params: PublisherBooksPageQuery,
  ): Promise<PublisherBooksPage> {
    if (slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const publisher = await this.dataSource.manager.findOne(Publisher, {
      select: { id: true },
      where: { slug, status: PublisherStatus.ACTIVE },
    });

    if (!publisher) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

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
      .where('b.publisher_id = :publisherId', { publisherId: publisher.id })
      .andWhere('b.status = :bookStatus', { bookStatus: BookStatus.ACTIVE })
      .limit(BOOKS_PAGE_SIZE + 1);

    if (params.sort === PublisherBooksSort.TOP_RATED) {
      query
        .orderBy('b.rating_score', 'DESC')
        .addOrderBy('b.rating_count', 'DESC')
        .addOrderBy('b.id', 'DESC');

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
    } else {
      const oldest = params.sort === PublisherBooksSort.OLDEST;

      query
        .orderBy('b.publishing_decision_date', oldest ? 'ASC' : 'DESC')
        .addOrderBy('b.id', oldest ? 'ASC' : 'DESC');

      if (params.afterDate !== undefined && params.afterId !== undefined) {
        query.andWhere(
          `(b.publishing_decision_date, b.id) ${oldest ? '>' : '<'} (:afterDate, :afterId)`,
          { afterDate: params.afterDate, afterId: params.afterId },
        );
      }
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
    const page = books.slice(0, BOOKS_PAGE_SIZE);
    const result: PublisherBooksPage = {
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

    if (books.length > BOOKS_PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next =
        params.sort === PublisherBooksSort.TOP_RATED
          ? {
              afterScore: last.ratingScore.toFixed(2),
              afterCount: last.ratingCount,
              afterId: last.id,
            }
          : { afterDate: last.publishingDecisionDate, afterId: last.id };
    }

    return result;
  }
}
