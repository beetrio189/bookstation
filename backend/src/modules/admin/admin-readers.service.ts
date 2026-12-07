import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository } from 'typeorm';
import { IdentityProvider } from '../../utils/enums/identity-provider.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { escapeLike } from '../../utils/escape-like';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { BookReview } from '../books/entities/book-review.entity';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { Publisher } from '../publishers/entities/publisher.entity';
import { User } from '../users/entities/user.entity';
import { ReadersQuery } from './dto/readers.query';
import { writeSystemLog } from './write-system-log';

const TRIGRAM_MIN_LENGTH = 3;

export interface ReaderListItem {
  id: string;
  name: string;
  notificationEmail: string;
  notificationEmailVerified: boolean;
  avatarPublicId: string | null;
  status: UserStatus;
  createdAt: Date;
}

export interface ReaderPage {
  items: ReaderListItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ReaderDetail extends ReaderListItem {
  bio: string | null;
  reviewCount: number;
  providers: { provider: IdentityProvider; verified: boolean }[];
  updatedAt: Date;
}

/**
 * Quản lý độc giả ở khu admin: admin và KDV xem; chỉ admin khóa, mở khóa, xóa tài khoản.
 * id luôn là users.id. Các thao tác ghi đều cần lý do (lưu vào log và gửi mail).
 */
@Injectable()
export class AdminReadersService {
  private readonly logger = new Logger(AdminReadersService.name);

  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
    private readonly mailQueueService: MailQueueService,
  ) {}

  private get manager(): EntityManager {
    return this.usersRepository.manager;
  }

  /**
   * Danh sách độc giả (kể cả chưa xác minh email), offset + tổng. Tìm theo tên trên
   * users.search_text: 1–2 ký tự khớp đầu tên, từ 3 ký tự trigram (khớp nhất trước).
   */
  async list(params: ReadersQuery): Promise<ReaderPage> {
    const query = this.manager
      .createQueryBuilder(User, 'user')
      .select('user.id', 'id')
      .addSelect('user.name', 'name')
      .addSelect('user.notification_email', 'notificationEmail')
      .addSelect(
        'user.notification_email_verified',
        'notificationEmailVerified',
      )
      .addSelect('user.avatar_public_id', 'avatarPublicId')
      .addSelect('user.status', 'status')
      .addSelect('user.created_at', 'createdAt')
      .where('user.role = :role', { role: RoleCode.READER });

    if (params.status) {
      query.andWhere('user.status = :status', { status: params.status });
    }

    if (params.q) {
      if (Array.from(params.q).length < TRIGRAM_MIN_LENGTH) {
        query.andWhere('user.search_text LIKE f_unaccent(lower(:prefix))', {
          prefix: `${escapeLike(params.q)}%`,
        });
      } else {
        query
          .andWhere('f_unaccent(lower(:q)) <% user.search_text', {
            q: params.q,
          })
          .orderBy(
            'word_similarity(f_unaccent(lower(:q)), user.search_text)',
            'DESC',
          );
      }
    }

    const total = await query.clone().getCount();
    const items = await query
      .addOrderBy('user.created_at', 'DESC')
      .addOrderBy('user.id', 'DESC')
      .offset((params.page - 1) * params.limit)
      .limit(params.limit)
      .getRawMany<ReaderListItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  /** Chi tiết độc giả, đủ cả phần công khai (FE không gọi thêm GET /users/:id) */
  async findOne(id: string): Promise<ReaderDetail> {
    const reader = await this.manager
      .createQueryBuilder(User, 'user')
      .select('user.id', 'id')
      .addSelect('user.name', 'name')
      .addSelect('user.notification_email', 'notificationEmail')
      .addSelect(
        'user.notification_email_verified',
        'notificationEmailVerified',
      )
      .addSelect('user.avatar_public_id', 'avatarPublicId')
      .addSelect('user.bio', 'bio')
      .addSelect('user.status', 'status')
      .addSelect(
        '(SELECT COUNT(*) FROM book_reviews r WHERE r.user_id = user.id)::int',
        'reviewCount',
      )
      .addSelect(
        `(SELECT COALESCE(json_agg(json_build_object('provider', p.provider, 'verified', p.verified) ORDER BY p.provider), '[]')
          FROM providers p WHERE p.user_id = user.id)`,
        'providers',
      )
      .addSelect('user.created_at', 'createdAt')
      .addSelect('user.updated_at', 'updatedAt')
      .where('user.id = :id', { id })
      .andWhere('user.role = :role', { role: RoleCode.READER })
      .getRawOne<ReaderDetail>();

    if (!reader) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return reader;
  }

  /**
   * Khóa độc giả: chặn đăng nhập (JWT guard đọc trạng thái mỗi request) và đăng xuất
   * mọi thiết bị. Đánh giá cũ vẫn hiện và vẫn tính điểm.
   */
  async lock(
    actorId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const reader = await this.manager.transaction(async (manager) => {
      const reader = await manager.findOne(User, {
        select: {
          id: true,
          name: true,
          notificationEmail: true,
          notificationEmailVerified: true,
          status: true,
        },
        where: { id, role: RoleCode.READER },
        lock: { mode: 'pessimistic_write' },
      });

      if (!reader) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      if (reader.status === UserStatus.LOCKED) {
        throw new AppException(ERRORS.READER_ALREADY_LOCKED);
      }

      await manager.update(User, { id }, { status: UserStatus.LOCKED });
      await manager.delete(RefreshToken, { userId: id });

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.READER_LOCK,
        targetId: id,
        targetName: reader.name,
        note,
      });

      return reader;
    });

    if (reader.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReaderLockedEmail(
          reader.id,
          reader.notificationEmail,
          note,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }

  async unlock(
    actorId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const reader = await this.manager.transaction(async (manager) => {
      const reader = await manager.findOne(User, {
        select: {
          id: true,
          name: true,
          notificationEmail: true,
          notificationEmailVerified: true,
          status: true,
        },
        where: { id, role: RoleCode.READER },
        lock: { mode: 'pessimistic_write' },
      });

      if (!reader) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      if (reader.status !== UserStatus.LOCKED) {
        throw new AppException(ERRORS.READER_NOT_LOCKED);
      }

      await manager.update(User, { id }, { status: UserStatus.ACTIVE });

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.READER_UNLOCK,
        targetId: id,
        targetName: reader.name,
        note,
      });

      return reader;
    });

    if (reader.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReaderUnlockedEmail(
          reader.id,
          reader.notificationEmail,
          note,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }

  /**
   * Xóa hẳn độc giả (chỉ admin). Khóa user (độc giả không viết thêm đánh giá được), rồi
   * các đánh giá, rồi sách và NXB bị ảnh hưởng theo thứ tự id (cùng thứ tự với API đánh
   * giá: đánh giá → sách → NXB, tránh chờ khóa vòng). Một câu UPDATE trừ sao/lượt khỏi
   * mọi sách (tính lại avg, score bằng m, C trong settings như applyRatingChange) và
   * trừ publishers.rating_count, TRƯỚC khi xóa user: FK CASCADE xóa đánh giá, câu trả
   * lời khảo sát, providers, refresh token; khiếu nại người này gửi giữ lại, reporter_id = null.
   */
  async remove(
    actorId: string,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const reader = await this.manager.transaction(async (manager) => {
      const reader = await manager.findOne(User, {
        select: {
          id: true,
          name: true,
          notificationEmail: true,
          notificationEmailVerified: true,
          status: true,
        },
        where: { id, role: RoleCode.READER },
        lock: { mode: 'pessimistic_write' },
      });

      if (!reader) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const reviews = await manager.find(BookReview, {
        select: { id: true, bookId: true },
        where: { userId: id },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });

      if (reviews.length > 0) {
        const bookIds = [...new Set(reviews.map(({ bookId }) => bookId))];
        const books = await manager.find(Book, {
          select: { id: true, publisherId: true },
          where: { id: In(bookIds) },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });

        await manager.find(Publisher, {
          select: { id: true },
          where: { id: In([...new Set(books.map((b) => b.publisherId))]) },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });

        const sum = 'b.rating_sum - r.sum';
        const count = 'b.rating_count - r.count';
        const avg = `round((${sum})::numeric / (${count}), 2)`;

        await manager.query(
          `WITH removed AS (
             SELECT book_id, SUM(rating)::int AS sum, COUNT(*)::int AS count
             FROM book_reviews
             WHERE user_id = $1
             GROUP BY book_id
           ), changed AS (
             UPDATE books b SET
               rating_sum = ${sum},
               rating_count = ${count},
               rating_avg = CASE WHEN ${count} = 0 THEN 0 ELSE ${avg} END,
               rating_score = CASE WHEN ${count} = 0 THEN 0
                 ELSE round((s.c * s.m + ${avg} * (${count})) / (s.c + ${count}), 2) END
             FROM removed r, (
               SELECT (SELECT value::numeric FROM settings WHERE key = 'rating_m') AS m,
                      (SELECT value::numeric FROM settings WHERE key = 'rating_c') AS c
             ) s
             WHERE b.id = r.book_id
             RETURNING b.publisher_id, r.count
           )
           UPDATE publishers p
           SET rating_count = p.rating_count - c.count
           FROM (
             SELECT publisher_id, SUM(count)::int AS count
             FROM changed
             GROUP BY publisher_id
           ) c
           WHERE p.id = c.publisher_id`,
          [id],
        );
      }

      await manager.delete(User, { id });

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.READER_DELETION,
        targetId: id,
        targetName: reader.name,
        note,
      });

      return reader;
    });

    if (reader.notificationEmailVerified) {
      try {
        await this.mailQueueService.enqueueReaderDeletedEmail(
          reader.id,
          reader.notificationEmail,
          note,
        );
      } catch (error) {
        this.logger.error(error);
      }
    }

    return {};
  }
}
