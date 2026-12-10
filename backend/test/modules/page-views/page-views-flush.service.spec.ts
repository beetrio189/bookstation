import { Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import {
  FLUSH_BATCH_SIZE,
  PageViewsFlushService,
} from '../../../src/modules/page-views/page-views-flush.service';

const BOOK_ID = '01930000-0000-7000-8000-000000000001';
const PUBLISHER_ID = '01930000-0000-7000-8000-000000000002';

// scanStream giả: trả các key khớp mẫu trong một lô
const scanOver = (keys: () => string[]) => (options: { match: string }) => {
  const prefix = options.match.replace('*', '');
  const matched = keys().filter((key) => key.startsWith(prefix));

  return (async function* () {
    yield matched;
  })();
};

describe('PageViewsFlushService', () => {
  let store: Record<string, Record<string, string>>;
  const redis = {
    scanStream: jest.fn(),
    rename: jest.fn(),
    hgetall: jest.fn(),
    del: jest.fn(),
  };
  const dataSource = { query: jest.fn() };
  const service = new PageViewsFlushService(
    dataSource as unknown as DataSource,
    redis as unknown as Redis,
  );

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  beforeEach(() => {
    jest.clearAllMocks();
    store = {};
    redis.scanStream.mockImplementation(scanOver(() => Object.keys(store)));
    redis.rename.mockImplementation((from: string, to: string) => {
      store[to] = store[from];
      delete store[from];
      return Promise.resolve('OK');
    });
    redis.hgetall.mockImplementation((key: string) =>
      Promise.resolve(store[key] ?? {}),
    );
    redis.del.mockImplementation((key: string) => {
      delete store[key];
      return Promise.resolve(1);
    });
    dataSource.query.mockResolvedValue([]);
  });

  it('snapshots each day hash, upserts it into that day and deletes the snapshot', async () => {
    store['pv:count:2026-12-08'] = { [`books:${BOOK_ID}`]: '3' };
    store['pv:count:2026-12-09'] = {
      [`books:${BOOK_ID}`]: '5',
      [`publishers:${PUBLISHER_ID}`]: '2',
    };

    await service.flush();

    expect(redis.rename).toHaveBeenCalledTimes(2);
    expect(dataSource.query).toHaveBeenCalledTimes(2);

    const byDate = Object.fromEntries(
      dataSource.query.mock.calls.map(([, params]) => [
        (params as unknown[])[3],
        params,
      ]),
    );

    expect(byDate['2026-12-08']).toEqual([
      ['books'],
      [BOOK_ID],
      [3],
      '2026-12-08',
    ]);
    expect(byDate['2026-12-09']).toEqual([
      ['books', 'publishers'],
      [BOOK_ID, PUBLISHER_ID],
      [5, 2],
      '2026-12-09',
    ]);
    expect(store).toEqual({});
  });

  it('adds to existing rows and only writes targets that still exist', async () => {
    store['pv:count:2026-12-09'] = { [`books:${BOOK_ID}`]: '1' };

    await service.flush();

    const [sql] = dataSource.query.mock.calls[0] as [string];

    expect(sql).toContain('views = page_views.views + EXCLUDED.views');
    expect(sql).toContain(
      'EXISTS (SELECT 1 FROM books b WHERE b.id = v.target_id)',
    );
    expect(sql).toContain(
      'EXISTS (SELECT 1 FROM publishers p WHERE p.id = v.target_id)',
    );
  });

  it('also flushes a snapshot left over by a failed run', async () => {
    store['pv:snap:2026-12-08:1700000000000'] = { [`books:${BOOK_ID}`]: '4' };

    await service.flush();

    expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), [
      ['books'],
      [BOOK_ID],
      [4],
      '2026-12-08',
    ]);
    expect(store).toEqual({});
  });

  it('keeps the snapshot when the upsert fails, so the next run retries it', async () => {
    store['pv:count:2026-12-09'] = { [`books:${BOOK_ID}`]: '1' };
    dataSource.query.mockRejectedValue(new Error('DB down'));

    await expect(service.flush()).rejects.toThrow('DB down');

    expect(Object.keys(store)).toEqual([
      expect.stringMatching(/^pv:snap:2026-12-09:\d+$/),
    ]);
  });

  it('ignores malformed fields', async () => {
    store['pv:count:2026-12-09'] = {
      [`books:${BOOK_ID}`]: '2',
      'books:not-a-uuid': '1',
      [`users:${BOOK_ID}`]: '1',
      [`publishers:${PUBLISHER_ID}`]: 'abc',
    };

    await service.flush();

    expect(dataSource.query).toHaveBeenCalledWith(expect.any(String), [
      ['books'],
      [BOOK_ID],
      [2],
      '2026-12-09',
    ]);
  });

  it('upserts in batches', async () => {
    const counts: Record<string, string> = {};

    for (let i = 0; i < FLUSH_BATCH_SIZE + 1; i++) {
      counts[`books:01930000-0000-7000-8000-${String(i).padStart(12, '0')}`] =
        '1';
    }
    store['pv:count:2026-12-09'] = counts;

    await service.flush();

    expect(dataSource.query).toHaveBeenCalledTimes(2);
    expect(
      (dataSource.query.mock.calls[1] as [string, unknown[][]])[1][1],
    ).toHaveLength(1);
  });

  it('does nothing when there is nothing to flush', async () => {
    await service.flush();

    expect(dataSource.query).not.toHaveBeenCalled();
  });
});
