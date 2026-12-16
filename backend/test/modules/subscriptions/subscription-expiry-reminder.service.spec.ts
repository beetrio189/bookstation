import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { SettingsService } from '../../../src/modules/settings/settings.service';
import { SubscriptionExpiryReminderService } from '../../../src/modules/subscriptions/subscription-expiry-reminder.service';

describe('SubscriptionExpiryReminderService', () => {
  const dataSource = { query: jest.fn() };
  const settingsService = { get: jest.fn() };
  const mailQueueService = { enqueueSubscriptionExpiringNotices: jest.fn() };
  const service = new SubscriptionExpiryReminderService(
    dataSource as unknown as DataSource,
    settingsService as unknown as SettingsService,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    settingsService.get.mockResolvedValue([30, 14, 7]);
  });

  it('emails every subscription that hits one of the reminder days today', async () => {
    dataSource.query.mockResolvedValue([
      {
        userId: 'owner-1',
        email: 'nxb@example.com',
        planName: 'Basic',
        periodEndsAt: new Date('2027-01-15T03:00:00Z'),
        daysLeft: 30,
        bookCount: 3,
        editorCount: 0,
        freeBookLimit: 10,
        freeEditorLimit: 1,
      },
    ]);

    await expect(service.remind()).resolves.toBe(1);

    expect(settingsService.get).toHaveBeenCalledWith(
      'subscriptionExpiryReminderDays',
    );
    expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), [
      [30, 14, 7],
      'active',
    ]);
    // So theo ngày giờ VN và bỏ NXB đã có gói hẹn nối liền
    const sql = dataSource.query.mock.calls[0][0] as string;
    expect(sql).toContain(
      "(now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + d.days",
    );
    expect(sql).toContain('n.period_starts_at <= s.period_ends_at');
    expect(
      mailQueueService.enqueueSubscriptionExpiringNotices,
    ).toHaveBeenCalledWith([
      {
        userId: 'owner-1',
        email: 'nxb@example.com',
        planName: 'Basic',
        periodEndsAt: '2027-01-15T03:00:00.000Z',
        daysLeft: 30,
        bookCount: 3,
        editorCount: 0,
        freeBookLimit: 10,
        freeEditorLimit: 1,
      },
    ]);
  });

  it('queues nothing when no subscription is due', async () => {
    dataSource.query.mockResolvedValue([]);

    await expect(service.remind()).resolves.toBe(0);
    expect(
      mailQueueService.enqueueSubscriptionExpiringNotices,
    ).not.toHaveBeenCalled();
  });
});
