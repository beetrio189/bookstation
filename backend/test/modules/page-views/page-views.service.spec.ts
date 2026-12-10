import { Logger } from '@nestjs/common';
import { Request } from 'express';
import Redis from 'ioredis';
import {
  PageViewsService,
  vietnamDate,
} from '../../../src/modules/page-views/page-views.service';
import { PageViewTargetType } from '../../../src/utils/enums/page-view-target-type.enum';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';

const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const requestFrom = (userAgent: string | undefined, ip = '1.2.3.4') =>
  ({ headers: { 'user-agent': userAgent }, ip }) as unknown as Request;

// record() không chờ Redis: đợi các promise ngầm chạy xong
const settle = () => new Promise((resolve) => setImmediate(resolve));

describe('PageViewsService', () => {
  const redis = { set: jest.fn(), hincrby: jest.fn() };
  const service = new PageViewsService(redis as unknown as Redis);

  beforeEach(() => {
    jest.resetAllMocks();
    redis.set.mockResolvedValue('OK');
    redis.hincrby.mockResolvedValue(1);
  });

  it('counts a guest by IP in a 30-minute window, into today (VN) hash', async () => {
    service.record(
      PageViewTargetType.BOOKS,
      'book-1',
      undefined,
      requestFrom(CHROME),
    );
    await settle();

    expect(redis.set).toHaveBeenCalledWith(
      'pv:seen:books:book-1:ip:1.2.3.4',
      '1',
      'EX',
      1800,
      'NX',
    );
    expect(redis.hincrby).toHaveBeenCalledWith(
      `pv:count:${vietnamDate(new Date())}`,
      'books:book-1',
      1,
    );
  });

  it('counts a reader by user id', async () => {
    service.record(
      PageViewTargetType.PUBLISHERS,
      'publisher-1',
      { id: 'user-1', role: RoleCode.READER },
      requestFrom(CHROME),
    );
    await settle();

    expect(redis.set).toHaveBeenCalledWith(
      'pv:seen:publishers:publisher-1:u:user-1',
      '1',
      'EX',
      1800,
      'NX',
    );
    expect(redis.hincrby).toHaveBeenCalledWith(
      expect.any(String),
      'publishers:publisher-1',
      1,
    );
  });

  it('does not count again within the window', async () => {
    redis.set.mockResolvedValue(null);

    service.record(
      PageViewTargetType.BOOKS,
      'book-1',
      undefined,
      requestFrom(CHROME),
    );
    await settle();

    expect(redis.hincrby).not.toHaveBeenCalled();
  });

  it.each([
    RoleCode.PUBLISHER,
    RoleCode.EDITOR,
    RoleCode.ADMIN,
    RoleCode.MODERATOR,
  ])('skips %s accounts', async (role) => {
    service.record(
      PageViewTargetType.BOOKS,
      'book-1',
      { id: 'user-1', role },
      requestFrom(CHROME),
    );
    await settle();

    expect(redis.set).not.toHaveBeenCalled();
  });

  it.each([
    ['a missing User-Agent', undefined],
    ['an empty User-Agent', ''],
    ['a bot', 'Mozilla/5.0 (compatible; Googlebot/2.1)'],
    ['curl', 'curl/8.4.0'],
  ])('skips %s', async (_case, userAgent) => {
    service.record(
      PageViewTargetType.BOOKS,
      'book-1',
      undefined,
      requestFrom(userAgent),
    );
    await settle();

    expect(redis.set).not.toHaveBeenCalled();
  });

  it('only logs when Redis fails', async () => {
    const logError = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    redis.set.mockRejectedValue(new Error('Redis down'));

    expect(() =>
      service.record(
        PageViewTargetType.BOOKS,
        'book-1',
        undefined,
        requestFrom(CHROME),
      ),
    ).not.toThrow();
    await settle();

    expect(logError).toHaveBeenCalled();
    logError.mockRestore();
  });

  it('uses the Vietnam date', () => {
    // 17:30 UTC ngày 09/12 = 00:30 ngày 10/12 giờ VN
    expect(vietnamDate(new Date('2026-12-09T17:30:00Z'))).toBe('2026-12-10');
  });
});
