import { Injectable, Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { SubscriptionStatus } from '../../utils/enums/subscription-status.enum';
import { Publisher } from '../publishers/entities/publisher.entity';
import { activateSubscription } from './activate-subscription';
import { Subscription } from './entities/subscription.entity';

const BATCH_SIZE = 500;

interface DueRow {
  id: string;
  publisherId: string | null;
}

/**
 * Job mỗi phút, hai việc ĐỘC LẬP:
 * 1. Gói active đã quá giờ kết thúc → ended (không cần xem gói hẹn).
 * 2. Gói scheduled đã tới giờ bắt đầu → kích hoạt (activateSubscription kết thúc
 *    gói active trước, cắt về lúc gói mới bắt đầu).
 * Mỗi gói một transaction, khóa dòng publishers như các API cấp / sửa / hủy để không
 * giẫm lên nhau; đọc lại điều kiện sau khi khóa. Lỗi ở một gói chỉ ghi log, làm tiếp
 * gói khác (phút sau tự thử lại). Không ghi system_logs, không gửi mail.
 */
@Injectable()
export class SubscriptionSyncService {
  private readonly logger = new Logger(SubscriptionSyncService.name);

  constructor(private readonly dataSource: DataSource) {}

  async sync(): Promise<{ ended: number; activated: number }> {
    const ended = await this.endExpired();
    const activated = await this.activateDue();

    if (ended > 0 || activated > 0) {
      this.logger.log(`Gói: kết thúc ${ended}, kích hoạt ${activated}`);
    }

    return { ended, activated };
  }

  private async endExpired(): Promise<number> {
    const rows = await this.dueRows(
      SubscriptionStatus.ACTIVE,
      'period_ends_at',
    ).getRawMany<DueRow>();

    return this.eachInTransaction(rows, async (manager, row) => {
      const result = await manager
        .createQueryBuilder()
        .update(Subscription)
        .set({ status: SubscriptionStatus.ENDED })
        .where('id = :id', { id: row.id })
        .andWhere('status = :active', { active: SubscriptionStatus.ACTIVE })
        .andWhere('period_ends_at <= now()')
        .execute();

      return (result.affected ?? 0) > 0;
    });
  }

  private async activateDue(): Promise<number> {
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

  /** Mỗi gói một transaction: khóa NXB (nếu còn) rồi làm; trả số gói đã đổi */
  private async eachInTransaction(
    rows: DueRow[],
    run: (manager: EntityManager, row: DueRow) => Promise<boolean>,
  ): Promise<number> {
    let changed = 0;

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

        if (done) {
          changed++;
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
