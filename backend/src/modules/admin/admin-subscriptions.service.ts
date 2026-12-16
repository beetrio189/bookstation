import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PageQuery } from '../../utils/dto/page.query';
import { SubscriptionStatus } from '../../utils/enums/subscription-status.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { Publisher } from '../publishers/entities/publisher.entity';
import {
  FREE_PLAN_DURATION,
  Plan,
} from '../subscriptions/entities/plan.entity';
import { activateSubscription } from '../subscriptions/activate-subscription';
import { Subscription } from '../subscriptions/entities/subscription.entity';
import { durationMonthsSql } from '../subscriptions/plan-query';
import { GrantSubscriptionDto } from './dto/grant-subscription.dto';
import { RequiredNoteDto } from './dto/required-note.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { writeSystemLog } from './write-system-log';

const START_GRACE_MS = 5 * 60 * 1000;

export interface GrantedSubscription {
  id: string;
  planName: string;
  durationMonths: number;
  price: number;
  bookLimit: number;
  editorLimit: number;
  periodStartsAt: Date;
  periodEndsAt: Date;
  createdAt: Date;
}

export interface SubscriptionHistoryItem {
  id: string;
  planName: string;
  durationMonths: number;
  bookLimit: number;
  editorLimit: number;
  price: number;
  status: SubscriptionStatus;
  periodStartsAt: Date;
  periodEndsAt: Date;
  createdAt: Date;
}

export interface SubscriptionHistoryPage {
  items: SubscriptionHistoryItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface GrantPlan {
  name: string;
  duration: string;
  durationMonths: number | null;
  bookLimit: number;
  editorLimit: number;
  featuredWeight: number;
  isFree: boolean;
  startsAt: Date;
  endsAt: Date;
  now: Date;
}

const formatDateTime = (value: Date) =>
  `${value.toLocaleDateString('en-GB', { timeZone: 'Asia/Ho_Chi_Minh' })} ` +
  value.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

@Injectable()
export class AdminSubscriptionsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Lịch sử cấp gói của một NXB, mới nhất trước. status lấy đúng như trong DB
   * (không tính lại theo giờ) để thấy được dòng nào job chưa cập nhật.
   * Gói đã hủy (cancelled) vẫn hiện.
   */
  async list(
    publisherId: string,
    params: PageQuery,
  ): Promise<SubscriptionHistoryPage> {
    const manager = this.dataSource.manager;

    if (!(await manager.existsBy(Publisher, { id: publisherId }))) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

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

  /**
   * Sửa kỳ gói (PUT, gửi đủ startsAt + endsAt).
   * - scheduled: sửa cả hai mốc; startsAt theo luật lúc cấp (trễ ≤ 5 phút = bây giờ).
   *   startsAt thành bây giờ thì kích hoạt luôn như lúc cấp.
   * - active: chỉ sửa endsAt, startsAt gửi lên bị bỏ qua. endsAt thành bây giờ
   *   thì đổi luôn status thành ended.
   * - ended / cancelled: 409.
   * endsAt trễ ≤ 5 phút = bây giờ. Không kiểm tra trùng kỳ với gói khác: gói đang
   * chạy chỉ bị cắt lúc gói hẹn kích hoạt. Không đổi gì thì trả gói, không ghi log.
   */
  async update(
    actorId: string,
    id: string,
    dto: UpdateSubscriptionDto,
  ): Promise<SubscriptionHistoryItem> {
    if (new Date(dto.endsAt).getTime() < Date.now() - START_GRACE_MS) {
      throw new AppException(ERRORS.SUBSCRIPTION_END_IN_PAST);
    }

    const found = await this.dataSource.manager.findOne(Subscription, {
      where: { id },
    });

    if (!found?.publisherId) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const publisherId = found.publisherId;

    return this.dataSource.transaction(async (manager) => {
      const publisher = await manager.findOne(Publisher, {
        where: { id: publisherId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!publisher) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const row = await manager
        .createQueryBuilder(Subscription, 's')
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
        .addSelect(
          'GREATEST(CAST(:startsAt AS timestamptz), statement_timestamp())',
          'newStartsAt',
        )
        .addSelect(
          'GREATEST(CAST(:endsAt AS timestamptz), statement_timestamp())',
          'newEndsAt',
        )
        .addSelect('statement_timestamp()', 'now')
        .where('s.id = :id', { id })
        .andWhere('s.publisher_id = :publisherId', { publisherId })
        .setParameters({ startsAt: dto.startsAt, endsAt: dto.endsAt })
        .getRawOne<
          SubscriptionHistoryItem & {
            newStartsAt: Date;
            newEndsAt: Date;
            now: Date;
          }
        >();

      if (!row) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const { now, newStartsAt, newEndsAt: endsAt, ...subscription } = row;
      const isScheduled = subscription.status === SubscriptionStatus.SCHEDULED;

      if (!isScheduled && subscription.status !== SubscriptionStatus.ACTIVE) {
        throw new AppException(ERRORS.SUBSCRIPTION_NOT_EDITABLE);
      }

      if (
        isScheduled &&
        new Date(dto.startsAt).getTime() < Date.now() - START_GRACE_MS
      ) {
        throw new AppException(ERRORS.SUBSCRIPTION_START_IN_PAST);
      }

      const startsAt = isScheduled ? newStartsAt : subscription.periodStartsAt;

      if (endsAt <= startsAt) {
        throw new AppException(ERRORS.SUBSCRIPTION_END_BEFORE_START);
      }

      if (
        startsAt.getTime() === subscription.periodStartsAt.getTime() &&
        endsAt.getTime() === subscription.periodEndsAt.getTime()
      ) {
        return subscription;
      }

      let status = subscription.status;

      await manager.update(Subscription, id, {
        periodStartsAt: startsAt,
        periodEndsAt: endsAt,
      });

      if (isScheduled && startsAt <= now) {
        await activateSubscription(manager, id);
        status = SubscriptionStatus.ACTIVE;
      } else if (!isScheduled && endsAt <= now) {
        await manager.update(Subscription, id, {
          status: SubscriptionStatus.ENDED,
        });
        status = SubscriptionStatus.ENDED;
      }

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.SUBSCRIPTION_UPDATE,
        targetId: publisherId,
        targetName: `${publisher.publisherName} – ${subscription.planName} ${subscription.durationMonths} tháng (${formatDateTime(subscription.periodStartsAt)} → ${formatDateTime(subscription.periodEndsAt)}) ⇒ (${formatDateTime(startsAt)} → ${formatDateTime(endsAt)})`,
        note: dto.note,
      });

      return {
        ...subscription,
        status,
        periodStartsAt: startsAt,
        periodEndsAt: endsAt,
      };
    });
  }

  /**
   * Hủy gói hẹn: chỉ đổi status thành cancelled, không xóa dòng, không đổi ngày giờ.
   * Xét theo status trong DB: gói hẹn đã tới giờ mà job chưa kích hoạt vẫn hủy được
   * (NXB chưa được hưởng gói đó). Gói đang chạy không bị ảnh hưởng vì chỉ bị cắt
   * lúc gói hẹn kích hoạt. NXB bị khóa vẫn hủy được.
   */
  async cancel(
    actorId: string,
    id: string,
    dto: RequiredNoteDto,
  ): Promise<Record<string, never>> {
    const found = await this.dataSource.manager.findOne(Subscription, {
      where: { id },
    });

    if (!found?.publisherId) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const publisherId = found.publisherId;

    await this.dataSource.transaction(async (manager) => {
      const publisher = await manager.findOne(Publisher, {
        where: { id: publisherId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!publisher) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const subscription = await manager
        .createQueryBuilder(Subscription, 's')
        .select('s.plan_name', 'planName')
        .addSelect(durationMonthsSql('s.duration'), 'durationMonths')
        .addSelect('s.status', 'status')
        .addSelect('s.period_starts_at', 'periodStartsAt')
        .addSelect('s.period_ends_at', 'periodEndsAt')
        .where('s.id = :id', { id })
        .andWhere('s.publisher_id = :publisherId', { publisherId })
        .getRawOne<{
          planName: string;
          durationMonths: number;
          status: SubscriptionStatus;
          periodStartsAt: Date;
          periodEndsAt: Date;
        }>();

      if (!subscription) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      if (subscription.status !== SubscriptionStatus.SCHEDULED) {
        throw new AppException(ERRORS.SUBSCRIPTION_NOT_CANCELLABLE);
      }

      await manager.update(Subscription, id, {
        status: SubscriptionStatus.CANCELLED,
      });

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.SUBSCRIPTION_DELETION,
        targetId: publisherId,
        targetName: `${publisher.publisherName} – ${subscription.planName} ${subscription.durationMonths} tháng (${formatDateTime(subscription.periodStartsAt)} → ${formatDateTime(subscription.periodEndsAt)})`,
        note: dto.note,
      });
    });

    return {};
  }

  /**
   * Nhân viên kinh doanh cấp gói cho NXB. Mọi thao tác ghi lên subscriptions của một NXB đều khóa
   * dòng publishers trước, nên các lần cấp / sửa / xóa cùng NXB chạy lần lượt.
   * - Kỳ mới [startsAt, startsAt + thời hạn) cộng tháng theo giờ Việt Nam.
   * - NXB đã có gói hẹn (scheduled): 409, kể cả khi gói mới chạy ngay.
   * - Gói mới luôn lưu dạng scheduled; startsAt là bây giờ thì kích hoạt luôn, còn
   *   không thì job kích hoạt khi tới giờ. Gói đang chạy chỉ bị cắt lúc kích hoạt.
   */
  async grant(
    actorId: string,
    publisherId: string,
    dto: GrantSubscriptionDto,
  ): Promise<GrantedSubscription> {
    if (new Date(dto.startsAt).getTime() < Date.now() - START_GRACE_MS) {
      throw new AppException(ERRORS.SUBSCRIPTION_START_IN_PAST);
    }

    return this.dataSource.transaction(async (manager) => {
      const publisher = await manager.findOne(Publisher, {
        where: { id: publisherId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!publisher) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const scheduled = await manager.findOne(Subscription, {
        where: { publisherId, status: SubscriptionStatus.SCHEDULED },
      });

      if (scheduled) {
        throw new AppException(ERRORS.SCHEDULED_SUBSCRIPTION_EXISTS);
      }

      const plan = await manager
        .createQueryBuilder(Plan, 'plan')
        .select('plan.name', 'name')
        .addSelect('plan.duration::text', 'duration')
        .addSelect(durationMonthsSql('plan.duration'), 'durationMonths')
        .addSelect('plan.book_limit', 'bookLimit')
        .addSelect('plan.editor_limit', 'editorLimit')
        .addSelect('plan.featured_weight', 'featuredWeight')
        .addSelect('plan.duration = CAST(:freeDuration AS interval)', 'isFree')
        .addSelect(
          'GREATEST(CAST(:startsAt AS timestamptz), statement_timestamp())',
          'startsAt',
        )
        .addSelect(
          'date_add(GREATEST(CAST(:startsAt AS timestamptz), statement_timestamp()), plan.duration, :zone)',
          'endsAt',
        )
        .addSelect('statement_timestamp()', 'now')
        .where('plan.id = :planId', { planId: dto.planId })
        .setParameters({
          startsAt: dto.startsAt,
          zone: 'Asia/Ho_Chi_Minh',
          freeDuration: FREE_PLAN_DURATION,
        })
        .getRawOne<GrantPlan>();

      if (!plan) {
        throw new AppException(ERRORS.PLAN_NOT_FOUND);
      }

      if (plan.isFree || plan.durationMonths === null) {
        throw new AppException(ERRORS.PLAN_NOT_GRANTABLE);
      }

      const { startsAt, endsAt, now } = plan;

      const subscription = await manager.save(
        manager.create(Subscription, {
          publisherId,
          planId: dto.planId,
          publisherName: publisher.publisherName,
          planName: plan.name,
          duration: plan.duration,
          bookLimit: plan.bookLimit,
          editorLimit: plan.editorLimit,
          featuredWeight: plan.featuredWeight,
          price: dto.price,
          status: SubscriptionStatus.SCHEDULED,
          periodStartsAt: startsAt,
          periodEndsAt: endsAt,
        }),
      );

      if (startsAt <= now) {
        await activateSubscription(manager, subscription.id);
      }

      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.SUBSCRIPTION_GRANT,
        targetId: publisherId,
        targetName: `${publisher.publisherName} – ${plan.name} ${plan.durationMonths} tháng (${formatDateTime(startsAt)} → ${formatDateTime(endsAt)})`,
        note: dto.note,
      });

      return {
        id: subscription.id,
        planName: subscription.planName,
        durationMonths: plan.durationMonths,
        price: subscription.price,
        bookLimit: subscription.bookLimit,
        editorLimit: subscription.editorLimit,
        periodStartsAt: subscription.periodStartsAt,
        periodEndsAt: subscription.periodEndsAt,
        createdAt: subscription.createdAt,
      };
    });
  }
}
