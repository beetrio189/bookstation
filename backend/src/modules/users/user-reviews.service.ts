import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { BookReview } from '../books/entities/book-review.entity';
import {
  Book,
  type Contributor,
  ContributorRole,
} from '../books/entities/book.entity';
import { Publisher } from '../publishers/entities/publisher.entity';
import { UserReviewsQuery } from './dto/user-reviews.query';
import { UsersService } from './users.service';

const PAGE_SIZE = 10;

export interface UserReviewsPage {
  reviews: {
    id: string;
    rating: number;
    comment: string | null;
    createdAt: Date;
    updatedAt: Date;
    book: {
      title: string;
      slug: string;
      coverPublicId: string | null;
      authors: string[];
      // false: sách bị ẩn hoặc NXB bị đình chỉ, FE không cho bấm vào sách
      canOpenBook: boolean;
    };
  }[];
  next?: { afterId: string };
}

@Injectable()
export class UserReviewsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Đánh giá của một độc giả (công khai), kể cả đánh giá chỉ có sao và trên sách không
   * xem được. Độc giả không có trang cá nhân thì 404 (như findReader). Mới nhất trước,
   * keyset theo id: lấy dư 1 dòng để biết còn trang sau.
   */
  async list(
    userId: string,
    params: UserReviewsQuery,
  ): Promise<UserReviewsPage> {
    await this.usersService.findReader(userId);

    const query = this.dataSource.manager
      .createQueryBuilder(BookReview, 'r')
      .select('r.id', 'id')
      .addSelect('r.rating', 'rating')
      .addSelect('r.comment', 'comment')
      .addSelect('r.created_at', 'createdAt')
      .addSelect('r.updated_at', 'updatedAt')
      .addSelect('b.title', 'title')
      .addSelect('b.slug', 'slug')
      .addSelect('b.cover_public_id', 'coverPublicId')
      .addSelect('b.contributors', 'contributors')
      .addSelect('b.status', 'bookStatus')
      .addSelect('p.status', 'publisherStatus')
      .innerJoin(Book, 'b', 'b.id = r.book_id')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .where('r.user_id = :userId', { userId })
      .orderBy('r.id', 'DESC')
      .limit(PAGE_SIZE + 1);

    if (params.afterId !== undefined) {
      query.andWhere('r.id < :afterId', { afterId: params.afterId });
    }

    const rows = await query.getRawMany<{
      id: string;
      rating: number;
      comment: string | null;
      createdAt: Date;
      updatedAt: Date;
      title: string;
      slug: string;
      coverPublicId: string | null;
      contributors: Contributor[];
      bookStatus: BookStatus;
      publisherStatus: PublisherStatus;
    }>();
    const page = rows.slice(0, PAGE_SIZE);
    const result: UserReviewsPage = {
      reviews: page.map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        book: {
          title: row.title,
          slug: row.slug,
          coverPublicId: row.coverPublicId,
          authors: row.contributors
            .filter(
              (contributor) => contributor.role === ContributorRole.AUTHOR,
            )
            .map((contributor) => contributor.name),
          canOpenBook:
            row.bookStatus === BookStatus.ACTIVE &&
            row.publisherStatus === PublisherStatus.ACTIVE,
        },
      })),
    };

    if (rows.length > PAGE_SIZE) {
      result.next = { afterId: page[page.length - 1].id };
    }

    return result;
  }
}
