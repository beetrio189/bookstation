import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource, In } from 'typeorm';
import { AdminSettingsService } from '../../../src/modules/admin/admin-settings.service';
import { Setting } from '../../../src/modules/settings/entities/setting.entity';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';

const OLD = new Date('2026-12-01T00:00:00Z');
const NEW = new Date('2026-12-16T03:00:00Z');

describe('AdminSettingsService', () => {
  const manager = {
    find: jest.fn(),
    upsert: jest.fn(),
    insert: jest.fn(),
    findOneOrFail: jest.fn(),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((work: (m: typeof manager) => unknown) =>
      work(manager),
    ),
  };
  const redis = { del: jest.fn() };
  const service = new AdminSettingsService(
    dataSource as unknown as DataSource,
    redis as unknown as Redis,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOneOrFail.mockResolvedValue({ name: 'NVKD A' });
    redis.del.mockResolvedValue(1);
  });

  describe('find', () => {
    it('returns only the keys of the role, with the latest update time', async () => {
      manager.find.mockResolvedValue([
        { key: 'plan_duration_months', value: [6, 12], updatedAt: OLD },
        {
          key: 'subscription_expiry_reminder_days',
          value: [7],
          updatedAt: NEW,
        },
      ]);

      await expect(service.find(RoleCode.SALES)).resolves.toEqual({
        planDurationMonths: [6, 12],
        subscriptionExpiryReminderDays: [7],
        updatedAt: NEW,
      });
      expect(manager.find).toHaveBeenCalledWith(Setting, {
        where: {
          key: In([
            'plan_duration_months',
            'subscription_expiry_reminder_days',
          ]),
        },
      });
    });

    it('fills a missing row with its default', async () => {
      manager.find.mockResolvedValue([]);

      await expect(service.find(RoleCode.ADMIN)).resolves.toEqual({
        passwordResetDailyLimit: 3,
        unverifiedAccountTtlDays: 7,
      });
    });
  });

  describe('update', () => {
    it('sorts the lists, saves every key and writes one log line', async () => {
      manager.find
        .mockResolvedValueOnce([
          { key: 'plan_duration_months', value: [6, 12, 24], updatedAt: OLD },
          {
            key: 'subscription_expiry_reminder_days',
            value: [30, 14, 7],
            updatedAt: OLD,
          },
        ])
        .mockResolvedValueOnce([
          { key: 'plan_duration_months', value: [3, 12], updatedAt: NEW },
          {
            key: 'subscription_expiry_reminder_days',
            value: [7],
            updatedAt: NEW,
          },
        ]);

      await expect(
        service.update('sales-1', RoleCode.SALES, {
          planDurationMonths: [12, 3],
          subscriptionExpiryReminderDays: [7],
        }),
      ).resolves.toEqual({
        planDurationMonths: [3, 12],
        subscriptionExpiryReminderDays: [7],
        updatedAt: NEW,
      });

      expect(manager.find).toHaveBeenNthCalledWith(1, Setting, {
        where: {
          key: In([
            'plan_duration_months',
            'subscription_expiry_reminder_days',
          ]),
        },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.upsert).toHaveBeenCalledWith(
        Setting,
        [
          { key: 'plan_duration_months', value: [3, 12] },
          { key: 'subscription_expiry_reminder_days', value: [7] },
        ],
        ['key'],
      );
      expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
        actorId: 'sales-1',
        actorName: 'NVKD A',
        actionType: SystemActionType.SETTING_UPDATE,
        targetId: '00000000-0000-0000-0000-000000000000',
        targetName:
          'Thời hạn gói (tháng): 6, 12, 24 → 3, 12; Mốc nhắc gói sắp hết hạn (ngày): 30, 14, 7 → 7',
        note: '',
      });
      expect(redis.del).not.toHaveBeenCalled();
    });

    it('sorts reminder days from the furthest', async () => {
      manager.find.mockResolvedValue([]);

      await service.update('sales-1', RoleCode.SALES, {
        planDurationMonths: [6],
        subscriptionExpiryReminderDays: [7, 30, 14],
      });

      expect(manager.upsert).toHaveBeenCalledWith(
        Setting,
        expect.arrayContaining([
          { key: 'subscription_expiry_reminder_days', value: [30, 14, 7] },
        ]),
        ['key'],
      );
    });

    it('still saves and logs when nothing changed', async () => {
      manager.find.mockResolvedValue([
        { key: 'daily_report_limit', value: 20, updatedAt: OLD },
        { key: 'featured_publisher_cache_minutes', value: 60, updatedAt: OLD },
      ]);

      await service.update('mod-1', RoleCode.MODERATOR, {
        dailyReportLimit: 20,
        featuredPublisherCacheMinutes: 60,
      });

      expect(manager.upsert).toHaveBeenCalled();
      expect(manager.insert).toHaveBeenCalledWith(
        SystemLog,
        expect.objectContaining({
          targetName:
            'Số khiếu nại mỗi độc giả mỗi ngày: 20 → 20; Đổi NXB nổi bật sau (phút): 60 → 60',
        }),
      );
      expect(redis.del).not.toHaveBeenCalled();
    });

    it('clears the featured publisher cache when its time changes', async () => {
      manager.find.mockResolvedValue([
        { key: 'featured_publisher_cache_minutes', value: 60, updatedAt: OLD },
      ]);

      await service.update('mod-1', RoleCode.MODERATOR, {
        dailyReportLimit: 20,
        featuredPublisherCacheMinutes: 15,
      });

      expect(redis.del).toHaveBeenCalledWith('home:featured-publisher');
    });

    it('still returns when the cache cannot be cleared', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      manager.find.mockResolvedValue([]);
      redis.del.mockRejectedValue(new Error('Redis down'));

      await expect(
        service.update('mod-1', RoleCode.MODERATOR, {
          dailyReportLimit: 20,
          featuredPublisherCacheMinutes: 15,
        }),
      ).resolves.toBeDefined();
    });
  });
});
