import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { SubscriptionStatus } from '../../utils/enums/subscription-status.enum';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { SubscriptionExpiredJobData } from '../mail/mail-queue.constants';
import { MailQueueService } from '../mail/mail-queue.service';
import { Publisher } from '../publishers/entities/publisher.entity';
import { activateSubscription } from './activate-subscription';
import { Subscription } from './entities/subscription.entity';

const BATCH_SIZE = 500;

interface DueRow {
  id: string;
  publisherId: string | null;
}

interface ExpiredRow extends Omit<
  SubscriptionExpiredJobData,
  'endedAt' | 'nextPlanName' | 'nextStartsAt'
> {
  endedAt: Date;
  nextPlanName: string | null;
  nextStartsAt: Date | null;
}

/**
 * Job mỗi phút, hai việc ĐỘC LẬP:
 * 1. Gói active đã quá giờ kết thúc → ended (không cần xem gói hẹn).
 * 2. Gói scheduled đã tới giờ bắt đầu → kích hoạt (activateSubscription kết thúc
 *    gói active trước, cắt về lúc gói mới bắt đầu).
 * Mỗi gói một transaction, khóa dòng publishers như các API cấp / sửa / hủy để không
 * giẫm lên nhau; đọc lại điều kiện sau khi khóa. Lỗi ở một gói chỉ ghi log, làm tiếp
 * gói khác (phút sau tự thử lại). Không ghi system_logs.
 *
 * Gói hết hạn tự nhiên (bước 1) thì commit xong mail cho chủ NXB "đã về Free", trừ khi
 * NXB có gói hẹn bắt đầu trước hoặc đúng lúc hết hạn (bước 2 cùng lượt sẽ kích hoạt ngay).
 * Gói bị cắt do gói mới kích hoạt đi qua activateSubscription nên không có mail này.
 */
@Injectable()
export class SubscriptionSyncService {
  private readonly logger = new Logger(SubscriptionSyncService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailQueueService: MailQueueService,
  ) {}

  async sync(): Promise<{ ended: number; activated: number }> {
    const ended = (await this.endExpired()).length;
    const activated = (await this.activateDue()).length;

    if (ended > 0 || activated > 0) {
      this.logger.log(`Gói: kết thúc ${ended}, kích hoạt ${activated}`);
    }

    return { ended, activated };
  }

  private async endExpired(): Promise<(ExpiredRow | null)[]> {
    const rows = await this.dueRows(
      SubscriptionStatus.ACTIVE,
      'period_ends_at',
    ).getRawMany<DueRow>();

    const ended = await this.eachInTransaction(rows, async (manager, row) => {
      const result = await manager
        .createQueryBuilder()
        .update(Subscription)
        .set({ status: SubscriptionStatus.ENDED })
        .where('id = :id', { id: row.id })
        .andWhere('status = :active', { active: SubscriptionStatus.ACTIVE })
        .andWhere('period_ends_at <= now()')
        .execute();

      if ((result.affected ?? 0) === 0) {
        return false;
      }

      if (!row.publisherId) {
        return null;
      }

      const [notice] = await manager.query<ExpiredRow[]>(
        `SELECT u.id AS "userId", u.notification_email AS email,
                s.plan_name AS "planName", s.period_ends_at AS "endedAt",
                n.plan_name AS "nextPlanName", n.period_starts_at AS "nextStartsAt",
                (SELECT count(*) FROM books b WHERE b.publisher_id = p.id)::int AS "bookCount",
                (SELECT count(*) FROM editors e WHERE e.publisher_id = p.id)::int AS "editorCount",
                f.book_limit AS "freeBookLimit", f.editor_limit AS "freeEditorLimit"
         FROM subscriptions s
         JOIN publishers p ON p.id = s.publisher_id
         JOIN users u ON u.id = p.user_id
         CROSS JOIN (SELECT book_limit, editor_limit FROM plans WHERE duration = 'infinity') f
         LEFT JOIN subscriptions n ON n.publisher_id = p.id AND n.status = 'scheduled'
         WHERE s.id = $1 AND u.status = $2`,
        [row.id, UserStatus.ACTIVE],
      );

      if (
        !notice ||
        (notice.nextStartsAt && notice.nextStartsAt <= notice.endedAt)
      ) {
        return null;
      }

      return notice;
    });

    for (const notice of ended) {
      if (notice) {
        await this.enqueueExpiredNotice(notice);
      }
    }

    return ended;
  }

  private async enqueueExpiredNotice({
    endedAt,
    nextPlanName,
    nextStartsAt,
    ...notice
  }: ExpiredRow): Promise<void> {
    try {
      await this.mailQueueService.enqueueSubscriptionExpiredNotice({
        ...notice,
        endedAt: new Date(endedAt).toISOString(),
        ...(nextPlanName &&
          nextStartsAt && {
            nextPlanName,
            nextStartsAt: new Date(nextStartsAt).toISOString(),
          }),
      });
    } catch (error) {
      this.logger.error(
        `Không đẩy được mail gói hết hạn cho ${notice.email}: ${(error as Error).message}`,
      );
    }
  }

  private async activateDue(): Promise<true[]> {
    const rows = await this.dueRows(
      SubscriptionStatus.SCHEDULED,
      'period_starts_at',
    )
      .andWhere('s.publisher_id IS NOT NULL')
      .getRawMany<DueRow>();

    return this.eachInTransaction(rows, async (manager, row) => {
      const stillDue = await manager
        .createQueryBuilder(Subscription, 's')
        .where('s.id = :id', { id: row.id })
        .andWhere('s.status = :scheduled', {
          scheduled: SubscriptionStatus.SCHEDULED,
        })
        .andWhere('s.period_starts_at <= now()')
        .getExists();

      if (!stillDue) {
        return false;
      }

      await activateSubscription(manager, row.id);

      return true;
    });
  }

  private dueRows(status: SubscriptionStatus, column: string) {
    return this.dataSource.manager
      .createQueryBuilder(Subscription, 's')
      .select('s.id', 'id')
      .addSelect('s.publisher_id', 'publisherId')
      .where('s.status = :status', { status })
      .andWhere(`s.${column} <= now()`)
      .orderBy(`s.${column}`, 'ASC')
      .limit(BATCH_SIZE);
  }

  /**
   * Mỗi gói một transaction: khóa NXB (nếu còn) rồi làm. run trả false nếu không đổi
   * gì; còn lại gom kết quả của các gói đã đổi (đã commit).
   */
  private async eachInTransaction<T>(
    rows: DueRow[],
    run: (manager: EntityManager, row: DueRow) => Promise<T | false>,
  ): Promise<T[]> {
    const changed: T[] = [];

    for (const row of rows) {
      try {
        const done = await this.dataSource.transaction(async (manager) => {
          if (row.publisherId) {
            await manager.findOne(Publisher, {
              where: { id: row.publisherId },
              lock: { mode: 'pessimistic_write' },
            });
          }

          return run(manager, row);
        });

        if (done !== false) {
          changed.push(done);
        }
      } catch (error) {
        this.logger.error(
          `Không cập nhật được gói ${row.id}: ${(error as Error).message}`,
        );
      }
    }

    return changed;
  }
}
