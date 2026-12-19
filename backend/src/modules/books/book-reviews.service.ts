import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { isUniqueViolation } from '../../utils/database-errors';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { cleanText } from '../banned-words/clean-text';
import { ModerationQueueService } from '../moderation/moderation-queue.service';
import { BannedWord } from '../banned-words/entities/banned-word.entity';
import { Publisher } from '../publishers/entities/publisher.entity';
import { User } from '../users/entities/user.entity';
import { BookReviewDto } from './dto/book-review.dto';
import { BookReviewSort, BookReviewsQuery } from './dto/book-reviews.query';
import { BookReview } from './entities/book-review.entity';
import { Book } from './entities/book.entity';

const PAGE_SIZE = 10;

export interface BookReviewsPage {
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

export type MyBookReview =
  | Pick<BookReview, 'id' | 'rating' | 'comment' | 'createdAt' | 'updatedAt'>
  | Record<string, never>;

export interface BookRating {
  ratingAvg: number;
  ratingCount: number;
  ratingScore: number;
}

export interface SavedBookReview {
  review: Pick<
    BookReview,
    'id' | 'rating' | 'comment' | 'createdAt' | 'updatedAt'
  >;
  book: BookRating;
}

/**
 * Cộng trừ số sao và số lượt vào sách rồi tính lại rating_avg (từ rating_sum, không
 * đếm lại bảng đánh giá) và rating_score bằng m, C hiện tại trong settings; hết đánh
 * giá thì cả hai về 0. Một câu UPDATE nên tự khóa dòng sách: hai đánh giá cùng lúc
 * chạy lần lượt, không ghi đè nhau. Số lượt đổi thì cộng/trừ luôn publishers.rating_count
 * của NXB (khóa dòng NXB sau dòng sách). Không có sách thì undefined.
 * Dùng chung cho viết/sửa/xóa đánh giá (và sau này xóa độc giả), gọi trong transaction.
 */
export async function applyRatingChange(
  manager: EntityManager,
  bookId: string,
  sumDelta: number,
  countDelta: number,
): Promise<BookRating | undefined> {
  const sum = 'b.rating_sum + $2::int';
  const count = 'b.rating_count + $3::int';
  const avg = `round((${sum})::numeric / (${count}), 2)`;
  const [rows] = await manager.query<
    [(BookRating & { publisherId: string })[], number]
  >(
    `UPDATE books b SET
       rating_sum = ${sum},
       rating_count = ${count},
       rating_avg = CASE WHEN ${count} = 0 THEN 0 ELSE ${avg} END,
       rating_score = CASE WHEN ${count} = 0 THEN 0
         ELSE round((s.c * s.m + ${avg} * (${count})) / (s.c + ${count}), 2) END
     FROM (
       SELECT (SELECT value::numeric FROM settings WHERE key = 'rating_m') AS m,
              (SELECT value::numeric FROM settings WHERE key = 'rating_c') AS c
     ) s
     WHERE b.id = $1
     RETURNING b.rating_avg::float8 AS "ratingAvg",
               b.rating_count AS "ratingCount",
               b.rating_score::float8 AS "ratingScore",
               b.publisher_id AS "publisherId"`,
    [bookId, sumDelta, countDelta],
  );
  const row = rows[0];

  if (!row) {
    return undefined;
  }

  if (countDelta !== 0) {
    await manager.update(
      Publisher,
      { id: row.publisherId },
      {
        ratingCount: () => `rating_count + ${Math.trunc(countDelta)}`,
        updatedAt: () => 'updated_at',
      },
    );
  }

  return {
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    ratingScore: row.ratingScore,
  };
}

@Injectable()
export class BookReviewsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly moderationQueueService: ModerationQueueService,
  ) {}

  /** Không có sách thì 404; sách bị ẩn hoặc NXB bị đình chỉ thì BOOK_HIDDEN (xóa đánh giá không gọi hàm này) */
  private async assertBookVisible(bookId: string): Promise<void> {
    const book = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select('b.status', 'status')
      .addSelect('p.status', 'publisherStatus')
      .innerJoin(Publisher, 'p', 'p.id = b.publisher_id')
      .where('b.id = :bookId', { bookId })
      .getRawOne<{ status: BookStatus; publisherStatus: PublisherStatus }>();

    if (!book) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    if (
      book.status !== BookStatus.ACTIVE ||
      book.publisherStatus !== PublisherStatus.ACTIVE
    ) {
      throw new AppException(ERRORS.BOOK_HIDDEN);
    }
  }

  /** Khớp nguyên từ hoặc nguyên cụm: thêm dấu cách hai đầu để "cu" không dính "cuốn" */
  private async assertCommentAllowed(comment?: string): Promise<void> {
    const text = cleanText(comment ?? '');

    if (!text) {
      return;
    }

    const isBlocked = await this.dataSource.manager
      .createQueryBuilder(BannedWord, 'banned')
      .where("strpos(:text, ' ' || banned.word || ' ') > 0", {
        text: ` ${text} `,
      })
      .getExists();

    if (isBlocked) {
      throw new AppException(ERRORS.REVIEW_COMMENT_BLOCKED);
    }
  }

  /**
   * Viết đánh giá: cập nhật điểm sách trước (khóa dòng sách, không có sách thì 404)
   * rồi thêm đánh giá; đã đánh giá sách này (unique (user_id, book_id)) thì 409 và
   * transaction trả lại điểm cũ. Lời bình rỗng lưu null. Trả kèm điểm mới để FE
   * cập nhật luôn dòng điểm. Sau commit đưa lời bình cho model chấm (không chờ).
   */
  async create(
    userId: string,
    bookId: string,
    dto: BookReviewDto,
  ): Promise<SavedBookReview> {
    await this.assertBookVisible(bookId);
    await this.assertCommentAllowed(dto.comment);

    let saved: SavedBookReview;

    try {
      saved = await this.dataSource.transaction(async (manager) => {
        const book = await applyRatingChange(manager, bookId, dto.rating, 1);

        if (!book) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        const review = await manager.save(
          manager.create(BookReview, {
            userId,
            bookId,
            rating: dto.rating,
            comment: dto.comment || null,
          }),
        );

        return {
          review: {
            id: review.id,
            rating: review.rating,
            comment: review.comment,
            createdAt: review.createdAt,
            updatedAt: review.updatedAt,
          },
          book,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ERRORS.REVIEW_ALREADY_EXISTS);
      }
      throw error;
    }

    await this.moderationQueueService.enqueueReviewCheck(saved.review);

    return saved;
  }

  /**
   * Sửa đánh giá của mình (thay cả sao lẫn lời bình; không gửi lời bình = xóa lời bình).
   * Khóa đánh giá trước; chưa có thì 404 (FE dùng POST). Luôn lưu, kể cả giống hệt cũ
   * (updated_at đổi nên hiện "đã chỉnh sửa", chấp nhận). Sao không đổi thì không
   * đụng điểm sách, chỉ đọc điểm hiện tại để trả về. Sau commit đưa lời bình cho model
   * chấm lại (không chờ).
   */
  async update(
    userId: string,
    bookId: string,
    dto: BookReviewDto,
  ): Promise<SavedBookReview> {
    await this.assertBookVisible(bookId);
    await this.assertCommentAllowed(dto.comment);

    const saved = await this.dataSource.transaction(async (manager) => {
      const review = await manager.findOne(BookReview, {
        where: { userId, bookId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!review) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const comment = dto.comment || null;
      const ratingDelta = dto.rating - review.rating;
      let book: BookRating | undefined;

      if (ratingDelta !== 0) {
        book = await applyRatingChange(manager, bookId, ratingDelta, 0);
      } else {
        book =
          (await manager.findOne(Book, {
            select: { ratingAvg: true, ratingCount: true, ratingScore: true },
            where: { id: bookId },
          })) ?? undefined;
      }

      review.rating = dto.rating;
      review.comment = comment;
      review.updatedAt = new Date();
      await manager.save(review);

      return {
        review: {
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt,
          updatedAt: review.updatedAt,
        },
        book: {
          ratingAvg: book!.ratingAvg,
          ratingCount: book!.ratingCount,
          ratingScore: book!.ratingScore,
        },
      };
    });

    await this.moderationQueueService.enqueueReviewCheck(saved.review);

    return saved;
  }

  /**
   * Xóa hẳn đánh giá của mình (không log) rồi trừ sao và lượt khỏi sách; hết đánh giá
   * thì điểm về 0. Khóa đánh giá trước (như PUT) nên hai request xóa cùng lúc thì cái
   * sau chờ rồi không thấy đánh giá nữa → 404. Trả điểm mới để FE cập nhật dòng điểm.
   */
  async remove(userId: string, bookId: string): Promise<{ book: BookRating }> {
    return this.dataSource.transaction(async (manager) => {
      const review = await manager.findOne(BookReview, {
        where: { userId, bookId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!review) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      await manager.delete(BookReview, { id: review.id });
      const book = await applyRatingChange(manager, bookId, -review.rating, -1);

      return { book: book! };
    });
  }

  /**
   * Đánh giá của chính độc giả cho một sách, kể cả đánh giá chỉ có sao (comment null).
   * Chưa đánh giá thì {}.
   */
  async findMine(userId: string, bookId: string): Promise<MyBookReview> {
    await this.assertBookVisible(bookId);

    const review = await this.dataSource.manager.findOne(BookReview, {
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        updatedAt: true,
      },
      where: { userId, bookId },
    });

    return review ?? {};
  }

  /**
   * Một đánh giá của sách (công khai), kể cả chỉ có sao: link từ khu quản trị
   * (/books/<slug>?review=<id>) ghim nó lên đầu trang sách. Sách kiểm tra như list();
   * đánh giá không có hoặc thuộc sách khác → 404.
   */
  async findOne(
    bookId: string,
    id: string,
  ): Promise<BookReviewsPage['reviews'][number]> {
    await this.assertBookVisible(bookId);

    const row = await this.dataSource.manager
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
      .where('r.id = :id', { id })
      .andWhere('r.book_id = :bookId', { bookId })
      .getRawOne<{
        id: string;
        rating: number;
        comment: string;
        createdAt: Date;
        updatedAt: Date;
        userId: string;
        userName: string;
        userAvatarPublicId: string | null;
      }>();

    if (!row) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return {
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
    };
  }

  /**
   * Đánh giá có lời bình của một sách (công khai), kể cả của tài khoản bị khóa.
   * Xếp theo id (uuidv7 = thời điểm viết), mới hoặc cũ nhất trước; lọc 1 số sao nếu có.
   * Keyset: lấy dư 1 dòng để biết còn trang sau; trang sau đứng sau id của dòng thứ 10.
   * Sách không tồn tại thì 404 (FE phân biệt với "chưa có đánh giá").
   */
  async list(
    bookId: string,
    params: BookReviewsQuery,
  ): Promise<BookReviewsPage> {
    await this.assertBookVisible(bookId);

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
      .limit(PAGE_SIZE + 1);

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
    const page = rows.slice(0, PAGE_SIZE);
    const result: BookReviewsPage = {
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

    if (rows.length > PAGE_SIZE) {
      result.next = { afterId: page[page.length - 1].id };
    }

    return result;
  }
}
