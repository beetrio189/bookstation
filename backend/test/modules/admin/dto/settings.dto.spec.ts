import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  AccountSettingsDto,
  ModerationSettingsDto,
  SalesSettingsDto,
} from '../../../../src/modules/admin/dto/settings.dto';

const errorsOf = async (cls: new () => object, body: object) =>
  (await validate(plainToInstance(cls, body))).map((e) => e.property);

describe('settings DTOs', () => {
  const SALES = {
    planDurationMonths: [6, 12, 24],
    subscriptionExpiryReminderDays: [30, 14, 7],
  };

  it('accepts valid sales settings', async () => {
    await expect(errorsOf(SalesSettingsDto, SALES)).resolves.toEqual([]);
  });

  it.each([
    ['no plan duration', { planDurationMonths: [] }],
    ['a duplicate duration', { planDurationMonths: [6, 6] }],
    ['a duration over 120', { planDurationMonths: [121] }],
    ['a fractional duration', { planDurationMonths: [1.5] }],
    [
      '11 durations',
      { planDurationMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
    ],
    ['no reminder', { subscriptionExpiryReminderDays: [] }],
    ['a reminder over 365 days', { subscriptionExpiryReminderDays: [366] }],
    ['6 reminders', { subscriptionExpiryReminderDays: [1, 2, 3, 4, 5, 6] }],
    ['a missing field', { subscriptionExpiryReminderDays: undefined }],
    ['a string instead of a list', { planDurationMonths: '6' }],
  ])('rejects %s', async (_, change) => {
    await expect(
      errorsOf(SalesSettingsDto, { ...SALES, ...change }),
    ).resolves.toHaveLength(1);
  });

  it.each([
    [{ dailyReportLimit: 0, featuredPublisherCacheMinutes: 60 }],
    [{ dailyReportLimit: 20, featuredPublisherCacheMinutes: 1441 }],
    [{ dailyReportLimit: '20', featuredPublisherCacheMinutes: 60 }],
    [{ featuredPublisherCacheMinutes: 60 }],
  ])('rejects moderation settings %j', async (body) => {
    await expect(errorsOf(ModerationSettingsDto, body)).resolves.toHaveLength(
      1,
    );
  });

  it.each([
    [{ passwordResetDailyLimit: 21, unverifiedAccountTtlDays: 7 }],
    [{ passwordResetDailyLimit: 3, unverifiedAccountTtlDays: 91 }],
    [{ passwordResetDailyLimit: 3 }],
  ])('rejects account settings %j', async (body) => {
    await expect(errorsOf(AccountSettingsDto, body)).resolves.toHaveLength(1);
  });

  it('accepts the edge values', async () => {
    await expect(
      errorsOf(ModerationSettingsDto, {
        dailyReportLimit: 1000,
        featuredPublisherCacheMinutes: 1,
      }),
    ).resolves.toEqual([]);
    await expect(
      errorsOf(AccountSettingsDto, {
        passwordResetDailyLimit: 20,
        unverifiedAccountTtlDays: 90,
      }),
    ).resolves.toEqual([]);
  });
});
