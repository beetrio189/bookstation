import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PageViewTargetType } from '../../utils/enums/page-view-target-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { AuthUser } from '../../utils/types/auth-user';
import {
  BookReviewSort,
  BookReviewsQuery,
} from '../books/dto/book-reviews.query';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { PageView } from '../page-views/entities/page-view.entity';
import { StatsRangeQuery } from '../stats/dto/stats-range.query';
import { StatsBucket, StatsUnit, statsUnit } from '../stats/stats-unit';
import { User } from '../users/entities/user.entity';
import { Publisher } from './entities/publisher.entity';
import { findPublisherId } from './find-publisher-id';

const TOP_BOOKS_LIMIT = 10;
const REVIEWS_PAGE_SIZE = 10;

export type RatingDistribution = Record<'1' | '2' | '3' | '4' | '5', number>;

export interface PublisherStatsOverview {
  // Ngày tạo NXB (giờ VN, YYYY-MM-DD): cận dưới của from, FE dùng cho "Tất cả"
  createdOn: string;
  books: { active: number; hidden: number };
  reviews: { count: number; average: number; distribution: RatingDistribution };
}

export interface PublisherStatsTimeline {
  unit: StatsUnit;
  buckets: (StatsBucket & { views: number })[];
}

export interface PublisherTopBooks {
  books: { id: string; title: string; status: BookStatus; views: number }[];
}

export interface PublisherBookStats {
  id: string;
  title: string;
  slug: string;
  status: BookStatus;
  coverPublicId: string | null;
  createdAt: Date;
  ratingCount: number;
  ratingAvg: number;
  distribution: RatingDistribution;
}

export interface PublisherBookTimeline {
  unit: StatsUnit;
  buckets: (StatsBucket & { views: number; newReviews: number })[];
}

export interface PublisherBookReviewsPage {
  reviews: {
    id: string;
    rating: number;
    comment: string;
    createdAt: Date;
    updatedAt: Date;
    user: { id: string; name: string; avatarPublicId: string | null };
  }[];
  next?: { afterId: string };
}

const UNIT_STEPS: Record<StatsUnit, string> = {
  day: '1 day',
  week: '1 week',
  month: '1 month',
  year: '1 year',
};

/**
 * Thống kê khu NXB (/publisher/stats), chỉ chủ NXB. Lượt xem đổ từ Redis mỗi 6 tiếng,
 * phân bố sao đọc MV book_rating_stats (refresh mỗi 6 tiếng) nên có thể trễ; số lượt,
 * điểm trung bình và đánh giá mới là số sống. Tính cả sách bị ẩn.
 */
@Injectable()
export class PublisherStatsService {
  constructor(private readonly dataSource: DataSource) {}

  async overview(user: AuthUser): Promise<PublisherStatsOverview> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );
    const publisher = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .select(
        "(p.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text",
        'createdOn',
      )
      .where('p.id = :publisherId', { publisherId })
      .getRawOne<{ createdOn: string }>();

    const books = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('COUNT(*) FILTER (WHERE b.status = :active)::int', 'active')
      .addSelect('COUNT(*) FILTER (WHERE b.status = :hidden)::int', 'hidden')
      .addSelect('COALESCE(SUM(b.rating_count), 0)::float8', 'ratingCount')
      .addSelect(
        `CASE WHEN COALESCE(SUM(b.rating_count), 0) = 0 THEN 0
         ELSE round(SUM(b.rating_sum)::numeric / SUM(b.rating_count), 2) END::float8`,
        'ratingAvg',
      )
      .where('b.publisher_id = :publisherId', { publisherId })
      .setParameters({ active: BookStatus.ACTIVE, hidden: BookStatus.HIDDEN })
      .getRawOne<{
        active: number;
        hidden: number;
        ratingCount: number;
        ratingAvg: number;
      }>();

    const [distribution] = await this.dataSource.query<RatingRow[]>(
      `SELECT COALESCE(SUM(s.r1), 0)::int AS r1,
              COALESCE(SUM(s.r2), 0)::int AS r2,
              COALESCE(SUM(s.r3), 0)::int AS r3,
              COALESCE(SUM(s.r4), 0)::int AS r4,
              COALESCE(SUM(s.r5), 0)::int AS r5
       FROM book_rating_stats s
       JOIN books b ON b.id = s.book_id
       WHERE b.publisher_id = $1`,
      [publisherId],
    );

    return {
      createdOn: publisher?.createdOn ?? '',
      books: { active: books?.active ?? 0, hidden: books?.hidden ?? 0 },
      reviews: {
        count: books?.ratingCount ?? 0,
        average: books?.ratingAvg ?? 0,
        distribution: toDistribution(distribution),
      },
    };
  }

  /**
   * Lượt xem trang NXB theo cột (ngày / tuần / tháng / năm tùy độ dài khoảng).
   * from không được trước ngày tạo NXB (giờ VN).
   */
  async timeline(
    user: AuthUser,
    params: StatsRangeQuery,
  ): Promise<PublisherStatsTimeline> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );
    const publisher = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .select(
        "(p.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text",
        'createdOn',
      )
      .where('p.id = :publisherId', { publisherId })
      .getRawOne<{ createdOn: string }>();

    if (!publisher || params.from < publisher.createdOn) {
      throw new AppException(ERRORS.VALIDATION_ERROR);
    }

    const unit = statsUnit(params.from, params.to);
    const buckets = await this.dataSource.query<
      PublisherStatsTimeline['buckets']
    >(
      `WITH buckets AS (
         SELECT GREATEST(g::date, $1::date) AS start_date,
                LEAST((g + $4::interval - INTERVAL '1 day')::date, $2::date) AS end_date
         FROM generate_series(date_trunc($3, $1::timestamp), $2::timestamp, $4::interval) AS g
       )
       SELECT b.start_date::text AS "start",
              b.end_date::text AS "end",
              (SELECT COALESCE(SUM(pv.views), 0)::int
               FROM page_views pv
               WHERE pv.target_type = 'publishers'
                 AND pv.target_id = $5
                 AND pv.date BETWEEN b.start_date AND b.end_date) AS "views"
       FROM buckets b
       ORDER BY b.start_date`,
      [params.from, params.to, unit, UNIT_STEPS[unit], publisherId],
    );

    return { unit, buckets };
  }

  /**
   * 10 sách nhiều lượt xem nhất trong khoảng (kể cả sách đang ẩn); sách không có lượt
   * xem nào thì không có trong danh sách.
   */
  async topBooks(
    user: AuthUser,
    params: StatsRangeQuery,
  ): Promise<PublisherTopBooks> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );
    const publisher = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'p')
      .select(
        "(p.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text",
        'createdOn',
      )
      .where('p.id = :publisherId', { publisherId })
      .getRawOne<{ createdOn: string }>();

    if (!publisher || params.from < publisher.createdOn) {
      throw new AppException(ERRORS.VALIDATION_ERROR);
    }

    const books = await this.dataSource.manager
      .createQueryBuilder(PageView, 'pv')
      .innerJoin(Book, 'b', 'b.id = pv.target_id')
      .select('b.id', 'id')
      .addSelect('b.title', 'title')
      .addSelect('b.status', 'status')
      .addSelect('SUM(pv.views)::int', 'views')
      .where('pv.target_type = :type', { type: PageViewTargetType.BOOKS })
      .andWhere('b.publisher_id = :publisherId', { publisherId })
      .andWhere('pv.date BETWEEN :from AND :to', {
        from: params.from,
        to: params.to,
      })
      .groupBy('b.id')
      .orderBy('views', 'DESC')
      .addOrderBy('b.id')
      .limit(TOP_BOOKS_LIMIT)
      .getRawMany<PublisherTopBooks['books'][number]>();

    return { books };
  }

  async book(user: AuthUser, bookId: string): Promise<PublisherBookStats> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );
    const book = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('b.id', 'id')
      .addSelect('b.title', 'title')
      .addSelect('b.slug', 'slug')
      .addSelect('b.status', 'status')
      .addSelect('b.cover_public_id', 'coverPublicId')
      .addSelect('b.created_at', 'createdAt')
      .addSelect('b.rating_count', 'ratingCount')
      .addSelect('b.rating_avg::float8', 'ratingAvg')
      .where('b.id = :bookId', { bookId })
      .andWhere('b.publisher_id = :publisherId', { publisherId })
      .getRawOne<Omit<PublisherBookStats, 'distribution'>>();

    if (!book) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const [distribution] = await this.dataSource.query<RatingRow[]>(
      'SELECT r1, r2, r3, r4, r5 FROM book_rating_stats WHERE book_id = $1',
      [bookId],
    );

    return { ...book, distribution: toDistribution(distribution) };
  }

  /**
   * Lượt xem và đánh giá mới (theo ngày tạo, giờ VN; mọi đánh giá còn tồn tại) của
   * 1 sách theo cột. from không được trước ngày tạo sách (giờ VN).
   */
  async bookTimeline(
    user: AuthUser,
    bookId: string,
    params: StatsRangeQuery,
  ): Promise<PublisherBookTimeline> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );
    const book = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select(
        "(b.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date::text",
        'createdOn',
      )
      .where('b.id = :bookId', { bookId })
      .andWhere('b.publisher_id = :publisherId', { publisherId })
      .getRawOne<{ createdOn: string }>();

    if (!book) {
      throw new AppException(ERRORS.NOT_FOUND);
    }
    if (params.from < book.createdOn) {
      throw new AppException(ERRORS.VALIDATION_ERROR);
    }

    const unit = statsUnit(params.from, params.to);
    const buckets = await this.dataSource.query<
      PublisherBookTimeline['buckets']
    >(
      `WITH buckets AS (
         SELECT GREATEST(g::date, $1::date) AS start_date,
                LEAST((g + $4::interval - INTERVAL '1 day')::date, $2::date) AS end_date
         FROM generate_series(date_trunc($3, $1::timestamp), $2::timestamp, $4::interval) AS g
       )
       SELECT b.start_date::text AS "start",
              b.end_date::text AS "end",
              (SELECT COALESCE(SUM(pv.views), 0)::int
               FROM page_views pv
               WHERE pv.target_type = 'books'
                 AND pv.target_id = $5
                 AND pv.date BETWEEN b.start_date AND b.end_date) AS "views",
              (SELECT COUNT(*)::int
               FROM book_reviews r
               WHERE r.book_id = $5
                 AND r.created_at >= b.start_date::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'
                 AND r.created_at < (b.end_date + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh') AS "newReviews"
       FROM buckets b
       ORDER BY b.start_date`,
      [params.from, params.to, unit, UNIT_STEPS[unit], bookId],
    );

    return { unit, buckets };
  }

  /**
   * Đánh giá có lời bình của 1 sách, như GET /books/:bookId/reviews nhưng sách phải
   * thuộc NXB và KHÔNG chặn sách bị ẩn. Keyset theo id (uuidv7), 10 mỗi trang.
   */
  async bookReviews(
    user: AuthUser,
    bookId: string,
    params: BookReviewsQuery,
  ): Promise<PublisherBookReviewsPage> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      true,
    );

    if (
      !(await this.dataSource.manager.existsBy(Book, {
        id: bookId,
        publisherId,
      }))
    ) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const isOldest = params.sort === BookReviewSort.OLDEST;
    const query = this.dataSource.manager
      .createQueryBuilder(BookReview, 'r')
      .select('r.id', 'id')
      .addSelect('r.rating', 'rating')
      .addSelect('r.comment', 'comment')
      .addSelect('r.created_at', 'createdAt')
      .addSelect('r.updated_at', 'updatedAt')
      .addSelect('u.id', 'userId')
      .addSelect('u.name', 'userName')
      .addSelect('u.avatar_public_id', 'userAvatarPublicId')
      .innerJoin(User, 'u', 'u.id = r.user_id')
      .where('r.book_id = :bookId', { bookId })
      .andWhere('r.comment IS NOT NULL')
      .orderBy('r.id', isOldest ? 'ASC' : 'DESC')
      .limit(REVIEWS_PAGE_SIZE + 1);

    if (params.rating !== undefined) {
      query.andWhere('r.rating = :rating', { rating: params.rating });
    }
    if (params.afterId !== undefined) {
      query.andWhere(isOldest ? 'r.id > :afterId' : 'r.id < :afterId', {
        afterId: params.afterId,
      });
    }

    const rows = await query.getRawMany<{
      id: string;
      rating: number;
      comment: string;
      createdAt: Date;
      updatedAt: Date;
      userId: string;
      userName: string;
      userAvatarPublicId: string | null;
    }>();
    const page = rows.slice(0, REVIEWS_PAGE_SIZE);
    const result: PublisherBookReviewsPage = {
      reviews: page.map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        user: {
          id: row.userId,
          name: row.userName,
          avatarPublicId: row.userAvatarPublicId,
        },
      })),
    };

    if (rows.length > REVIEWS_PAGE_SIZE) {
      result.next = { afterId: page[page.length - 1].id };
    }

    return result;
  }
}

interface RatingRow {
  r1: number;
  r2: number;
  r3: number;
  r4: number;
  r5: number;
}

const toDistribution = (row: RatingRow | undefined): RatingDistribution => ({
  '1': row?.r1 ?? 0,
  '2': row?.r2 ?? 0,
  '3': row?.r3 ?? 0,
  '4': row?.r4 ?? 0,
  '5': row?.r5 ?? 0,
});
