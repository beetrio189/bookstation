import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserStatus } from '../../utils/enums/user-status.enum';
import { SubscriptionExpiringJobData } from '../mail/mail-queue.constants';
import { MailQueueService } from '../mail/mail-queue.service';
import { SettingsService } from '../settings/settings.service';

interface ExpiringRow extends Omit<
  SubscriptionExpiringJobData,
  'periodEndsAt'
> {
  periodEndsAt: Date;
}

/**
 * Job mỗi ngày 9:00 giờ VN: nhắc chủ NXB khi gói trả phí còn đúng d ngày, với mỗi mốc d
 * nhân viên kinh doanh cài (settings subscription_expiry_reminder_days, ít nhất 1 mốc).
 * So theo NGÀY giờ VN nên mỗi gói rơi vào mỗi mốc đúng 1 lần mà không cần lưu đã nhắc;
 * hôm nào job không chạy thì mất mail của hôm đó. Bỏ qua NXB đã có gói hẹn bắt đầu
 * trước hoặc đúng lúc gói này hết hạn (không rơi về Free), NXB bị khóa như mail gói khác.
 */
@Injectable()
export class SubscriptionExpiryReminderService {
  private readonly logger = new Logger(SubscriptionExpiryReminderService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly settingsService: SettingsService,
    private readonly mailQueueService: MailQueueService,
  ) {}

  async remind(): Promise<number> {
    const days = await this.settingsService.get(
      'subscriptionExpiryReminderDays',
    );

    const rows = await this.dataSource.query<ExpiringRow[]>(
      `SELECT u.id AS "userId", u.notification_email AS email,
              s.plan_name AS "planName", s.period_ends_at AS "periodEndsAt",
              d.days AS "daysLeft",
              (SELECT count(*) FROM books b WHERE b.publisher_id = p.id)::int AS "bookCount",
              (SELECT count(*) FROM editors e WHERE e.publisher_id = p.id)::int AS "editorCount",
              f.book_limit AS "freeBookLimit", f.editor_limit AS "freeEditorLimit"
       FROM subscriptions s
       JOIN publishers p ON p.id = s.publisher_id
       JOIN users u ON u.id = p.user_id
       CROSS JOIN unnest($1::int[]) AS d(days)
       CROSS JOIN (SELECT book_limit, editor_limit FROM plans WHERE duration = 'infinity') f
       WHERE s.status = 'active'
         AND u.status = $2
         AND (s.period_ends_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
             = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + d.days
         AND NOT EXISTS (
           SELECT 1 FROM subscriptions n
           WHERE n.publisher_id = s.publisher_id
             AND n.status = 'scheduled'
             AND n.period_starts_at <= s.period_ends_at
         )`,
      [days, UserStatus.ACTIVE],
    );

    if (rows.length > 0) {
      await this.mailQueueService.enqueueSubscriptionExpiringNotices(
        rows.map(({ periodEndsAt, ...row }) => ({
          ...row,
          periodEndsAt: new Date(periodEndsAt).toISOString(),
        })),
      );
      this.logger.log(`Đã đẩy ${rows.length} mail nhắc gói sắp hết hạn`);
    }

    return rows.length;
  }
}
