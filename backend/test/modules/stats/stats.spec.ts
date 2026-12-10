import { Logger, ValidationPipe } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { vietnamDate } from '../../../src/modules/page-views/page-views.service';
import { StatsRangeQuery } from '../../../src/modules/stats/dto/stats-range.query';
import { RatingStatsRefreshService } from '../../../src/modules/stats/rating-stats-refresh.service';
import { statsUnit } from '../../../src/modules/stats/stats-unit';
import { validationExceptionFactory } from '../../../src/utils/errors/validation-exception.factory';

describe('statsUnit', () => {
  it.each([
    ['2026-12-10', '2026-12-10', 'day'],
    ['2026-11-10', '2026-12-10', 'day'], // 31 ngày
    ['2026-11-09', '2026-12-10', 'week'], // 32 ngày
    ['2026-06-11', '2026-12-10', 'week'], // 183 ngày
    ['2026-06-10', '2026-12-10', 'month'], // 184 ngày
    ['2024-12-10', '2026-12-10', 'month'], // 731 ngày
    ['2024-12-09', '2026-12-10', 'year'], // 732 ngày
  ])('%s → %s is %s', (from, to, unit) => {
    expect(statsUnit(from, to)).toBe(unit);
  });
});

describe('StatsRangeQuery', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    exceptionFactory: validationExceptionFactory,
  });
  const validate = (value: unknown) =>
    pipe.transform(value, { type: 'query', metatype: StatsRangeQuery });
  const today = vietnamDate(new Date());

  it('accepts a range ending today', async () => {
    await expect(
      validate({ from: '2026-01-01', to: today }),
    ).resolves.toMatchObject({ from: '2026-01-01', to: today });
  });

  it('accepts a single day', async () => {
    await expect(
      validate({ from: '2026-01-01', to: '2026-01-01' }),
    ).resolves.toBeDefined();
  });

  it.each([
    ['a missing range', {}],
    ['a missing to', { from: '2026-01-01' }],
    ['a date with time', { from: '2026-01-01T00:00:00Z', to: '2026-01-02' }],
    ['an impossible date', { from: '2026-02-30', to: '2026-03-01' }],
    ['to before from', { from: '2026-03-02', to: '2026-03-01' }],
    ['to after today', { from: '2026-01-01', to: '2999-01-01' }],
  ])('rejects %s', async (_label, query) => {
    await expect(validate(query)).rejects.toMatchObject({ status: 400 });
  });
});

describe('RatingStatsRefreshService', () => {
  it('refreshes the rating view without blocking readers', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const dataSource = { query: jest.fn().mockResolvedValue([]) };
    const service = new RatingStatsRefreshService(
      dataSource as unknown as DataSource,
    );

    await service.refresh();

    expect(dataSource.query).toHaveBeenCalledWith(
      'REFRESH MATERIALIZED VIEW CONCURRENTLY book_rating_stats',
    );
  });
});
