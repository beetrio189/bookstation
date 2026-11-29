import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { Publisher } from '../publishers/entities/publisher.entity';
import { User } from '../users/entities/user.entity';
import { NewestBooksQuery } from './dto/newest-books.query';
import { Book, Contributor, ContributorRole } from './entities/book.entity';

const PAGE_SIZE = 10;

export interface NewestBooksPage {
  items: {
    id: string;
    slug: string;
    title: string;
    description: string | null;
    coverPublicId: string | null;
    authors: string[];
    publisherName: string;
    ratingAvg: number | null;
    ratingCount: number;
  }[];
  next?: { afterDate: string; afterId: string };
}

@Injectable()
export class BooksService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Sách mới nhất theo ngày quyết định xuất bản (index (publishing_decision_date DESC,
   * id DESC)), ẩn sách của NXB bị khóa. Phân trang keyset: lấy dư 1 cuốn để biết còn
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
      .addSelect('b.publishing_decision_date::text', 'publishingDecisionDate')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .innerJoin(User, 'u', 'u.id = p.user_id AND u.status = :active', {
        active: UserStatus.ACTIVE,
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
      ratingAvg: number | null;
      ratingCount: number;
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
}
