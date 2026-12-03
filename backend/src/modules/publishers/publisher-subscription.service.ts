import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PageQuery } from '../../utils/dto/page.query';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import type {
  SubscriptionHistoryItem,
  SubscriptionHistoryPage,
} from '../admin/admin-subscriptions.service';
import { FREE_PLAN_DURATION } from '../subscriptions/entities/plan.entity';
import { Subscription } from '../subscriptions/entities/subscription.entity';
import { durationMonthsSql } from '../subscriptions/plan-query';
import { ACTIVE_PERIOD } from '../subscriptions/plan-subscribers';
import { findPublisherId } from './find-publisher-id';

export interface CurrentSubscription {
  current: {
    planName: string;
    durationMonths: number | null;
    bookLimit: number;
    editorLimit: number;
    periodStartsAt: Date | null;
    periodEndsAt: Date | null;
  };
  usage: {
    books: number;
    editors: number;
  };
}

interface Row {
  planName: string;
  durationMonths: number | null;
  bookLimit: number;
  editorLimit: number;
  periodStartsAt: Date | null;
  periodEndsAt: Date | null;
  books: number;
  editors: number;
}

@Injectable()
export class PublisherSubscriptionService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Gói hiện tại và mức đã dùng của NXB mà user này là chủ hoặc biên tập viên.
   * Một câu SQL nên các số đọc cùng một thời điểm, không cần transaction.
   * Đang trong kỳ: lấy từ snapshot lần cấp gói (đúng thứ NXB được cấp, kể cả gói
   * đã bị sửa hoặc xóa); không có kỳ: gói Free với giá trị hiện tại. Snapshot
   * NOT NULL nên COALESCE chỉ rơi về Free khi không có kỳ.
   */
  async getCurrent(userId: string): Promise<CurrentSubscription> {
    const [row] = await this.dataSource.query<Row[]>(
      `SELECT COALESCE(cur.plan_name, fp.name) AS "planName",
              ${durationMonthsSql('cur.duration')} AS "durationMonths",
              COALESCE(cur.book_limit, fp.book_limit) AS "bookLimit",
              COALESCE(cur.editor_limit, fp.editor_limit) AS "editorLimit",
              cur.period_starts_at AS "periodStartsAt",
              cur.period_ends_at AS "periodEndsAt",
              (SELECT count(*)::int FROM books b WHERE b.publisher_id = me.id) AS books,
              (SELECT count(*)::int FROM editors e WHERE e.publisher_id = me.id) AS editors
       FROM (
         SELECT p.id FROM publishers p WHERE p.user_id = $1
         UNION ALL
         SELECT p.id
         FROM editors e JOIN publishers p ON p.id = e.publisher_id
         WHERE e.user_id = $1
       ) me
       LEFT JOIN LATERAL (
         SELECT s.plan_name, s.duration, s.book_limit, s.editor_limit,
                s.period_starts_at, s.period_ends_at
         FROM subscriptions s
         WHERE s.publisher_id = me.id AND ${ACTIVE_PERIOD}
         ORDER BY s.period_ends_at DESC
         LIMIT 1
       ) cur ON true
       LEFT JOIN plans fp ON fp.duration = '${FREE_PLAN_DURATION}'`,
      [userId],
    );

    if (!row) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const { books, editors, ...current } = row;

    return { current, usage: { books, editors } };
  }

  /**
   * Lịch sử gói của NXB mà user này là CHỦ (id NXB lấy từ người gọi, không từ URL),
   * mới nhất trước. status lấy đúng như trong DB; gói đã hủy vẫn hiện.
   */
  async history(
    userId: string,
    params: PageQuery,
  ): Promise<SubscriptionHistoryPage> {
    const manager = this.dataSource.manager;
    const publisherId = await findPublisherId(manager, userId, true);

    const query = manager
      .createQueryBuilder(Subscription, 's')
      .where('s.publisher_id = :publisherId', { publisherId });

    const total = await query.clone().getCount();
    const items = await query
      .select('s.id', 'id')
      .addSelect('s.plan_name', 'planName')
      .addSelect(durationMonthsSql('s.duration'), 'durationMonths')
      .addSelect('s.book_limit', 'bookLimit')
      .addSelect('s.editor_limit', 'editorLimit')
      .addSelect('s.price', 'price')
      .addSelect('s.status', 'status')
      .addSelect('s.period_starts_at', 'periodStartsAt')
      .addSelect('s.period_ends_at', 'periodEndsAt')
      .addSelect('s.created_at', 'createdAt')
      .orderBy('s.period_starts_at', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .offset((params.page - 1) * params.limit)
      .limit(params.limit)
      .getRawMany<SubscriptionHistoryItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }
}
