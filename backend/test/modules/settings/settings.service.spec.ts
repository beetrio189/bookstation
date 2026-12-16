import { DataSource } from 'typeorm';
import { Setting } from '../../../src/modules/settings/entities/setting.entity';
import { SettingsService } from '../../../src/modules/settings/settings.service';

describe('SettingsService', () => {
  const manager = { findOneBy: jest.fn() };
  const service = new SettingsService({ manager } as unknown as DataSource);

  beforeEach(() => jest.clearAllMocks());

  it('reads the value stored under the snake_case key', async () => {
    manager.findOneBy.mockResolvedValue({ value: [12, 24] });

    await expect(service.get('planDurationMonths')).resolves.toEqual([12, 24]);
    expect(manager.findOneBy).toHaveBeenCalledWith(Setting, {
      key: 'plan_duration_months',
    });
  });

  it('falls back to the default when the row is missing', async () => {
    manager.findOneBy.mockResolvedValue(null);

    await expect(service.get('dailyReportLimit')).resolves.toBe(20);
  });

  it('reads inside the given transaction', async () => {
    const other = { findOneBy: jest.fn().mockResolvedValue({ value: 5 }) };

    await expect(
      service.get('passwordResetDailyLimit', other as never),
    ).resolves.toBe(5);
    expect(manager.findOneBy).not.toHaveBeenCalled();
  });
});
