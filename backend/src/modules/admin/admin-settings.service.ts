import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource, In } from 'typeorm';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { FEATURED_PUBLISHER_CACHE_KEY } from '../publishers/publisher-featured.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { Setting } from '../settings/entities/setting.entity';
import {
  SETTING_DEFAULTS,
  SETTING_KEYS,
  SETTING_LABELS,
  SETTINGS_BY_ROLE,
  type SettingName,
  type SettingsRole,
  type SettingValues,
} from '../settings/settings.constants';
import { writeSystemLog } from './write-system-log';

const NO_TARGET_ID = '00000000-0000-0000-0000-000000000000';

export type SettingsView = Partial<SettingValues> & { updatedAt?: Date };

const formatValue = (value: unknown) =>
  Array.isArray(value) ? value.join(', ') : String(value);

/**
 * Xem và sửa config theo role: mỗi role chỉ thấy và sửa các key của mình
 * (SETTINGS_BY_ROLE). rating_m, rating_c không nằm trong danh sách nên không bao giờ lộ.
 */
@Injectable()
export class AdminSettingsService {
  private readonly logger = new Logger(AdminSettingsService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async find(role: SettingsRole): Promise<SettingsView> {
    const names = SETTINGS_BY_ROLE[role];
    const rows = await this.dataSource.manager.find(Setting, {
      where: { key: In(names.map((name) => SETTING_KEYS[name])) },
    });

    const view: SettingsView = {};
    const byKey = new Map(rows.map((row) => [row.key, row]));

    for (const name of names) {
      const row = byKey.get(SETTING_KEYS[name]);

      (view as Record<SettingName, unknown>)[name] =
        row?.value ?? SETTING_DEFAULTS[name];

      if (row && (!view.updatedAt || row.updatedAt > view.updatedAt)) {
        view.updatedAt = row.updatedAt;
      }
    }

    return view;
  }

  /**
   * PUT: luôn lưu và ghi 1 dòng log chung kể cả không đổi gì. Mảng được sắp lại:
   * thời hạn gói tăng dần, mốc nhắc giảm dần. Đổi thời gian giữ NXB nổi bật thì
   * xóa cache để trang chủ bốc lại theo thời gian mới.
   */
  async update(
    actorId: string,
    role: SettingsRole,
    values: Partial<SettingValues>,
  ): Promise<SettingsView> {
    const names = SETTINGS_BY_ROLE[role];
    const next: Partial<SettingValues> = { ...values };

    if (next.planDurationMonths) {
      next.planDurationMonths = [...next.planDurationMonths].sort(
        (a, b) => a - b,
      );
    }

    if (next.subscriptionExpiryReminderDays) {
      next.subscriptionExpiryReminderDays = [
        ...next.subscriptionExpiryReminderDays,
      ].sort((a, b) => b - a);
    }

    const { view, changed } = await this.dataSource.transaction(
      async (manager) => {
        const keys = names.map((name) => SETTING_KEYS[name]);
        const beforeRows = await manager.find(Setting, {
          where: { key: In(keys) },
          lock: { mode: 'pessimistic_write' },
        });

        const before: Partial<SettingValues> = {};
        const beforeByKey = new Map(beforeRows.map((row) => [row.key, row]));

        for (const name of names) {
          (before as Record<SettingName, unknown>)[name] =
            beforeByKey.get(SETTING_KEYS[name])?.value ??
            SETTING_DEFAULTS[name];
        }

        await manager.upsert(
          Setting,
          names.map((name) => ({ key: SETTING_KEYS[name], value: next[name] })),
          ['key'],
        );

        await writeSystemLog(manager, actorId, {
          actionType: SystemActionType.SETTING_UPDATE,
          targetId: NO_TARGET_ID,
          targetName: names
            .map(
              (name) =>
                `${SETTING_LABELS[name]}: ${formatValue(before[name])} → ${formatValue(next[name])}`,
            )
            .join('; '),
          note: '',
        });

        const rows = await manager.find(Setting, { where: { key: In(keys) } });

        const after: SettingsView = {};
        const byKey = new Map(rows.map((row) => [row.key, row]));

        for (const name of names) {
          const row = byKey.get(SETTING_KEYS[name]);

          (after as Record<SettingName, unknown>)[name] =
            row?.value ?? SETTING_DEFAULTS[name];

          if (row && (!after.updatedAt || row.updatedAt > after.updatedAt)) {
            after.updatedAt = row.updatedAt;
          }
        }

        return {
          view: after,
          changed: names.filter(
            (name) =>
              JSON.stringify(before[name]) !== JSON.stringify(next[name]),
          ),
        };
      },
    );

    if (changed.includes('featuredPublisherCacheMinutes')) {
      await this.redis
        .del(FEATURED_PUBLISHER_CACHE_KEY)
        .catch((error: Error) =>
          this.logger.error(
            `Không xóa được cache NXB nổi bật: ${error.message}`,
          ),
        );
    }

    return view;
  }
}
