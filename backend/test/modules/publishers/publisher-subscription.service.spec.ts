import { DataSource } from 'typeorm';
import { PublisherSubscriptionService } from '../../../src/modules/publishers/publisher-subscription.service';
import { AppException } from '../../../src/utils/errors/app.exception';

describe('PublisherSubscriptionService', () => {
  const query = jest.fn();
  const service = new PublisherSubscriptionService({
    query,
  } as unknown as DataSource);

  beforeEach(() => jest.clearAllMocks());

  it('splits the row into current plan and usage', async () => {
    const endsAt = new Date('2027-05-20T00:00:00.000Z');
    query.mockResolvedValue([
      {
        planName: 'Pro',
        durationMonths: 12,
        bookLimit: 500000,
        editorLimit: 10,
        periodStartsAt: new Date('2026-05-20T00:00:00.000Z'),
        periodEndsAt: endsAt,
        books: 37,
        editors: 2,
      },
    ]);

    await expect(service.getCurrent('user-1')).resolves.toEqual({
      current: {
        planName: 'Pro',
        durationMonths: 12,
        bookLimit: 500000,
        editorLimit: 10,
        periodStartsAt: new Date('2026-05-20T00:00:00.000Z'),
        periodEndsAt: endsAt,
      },
      usage: { books: 37, editors: 2 },
    });
  });

  it('runs a single query that finds the publisher as owner or editor and falls back to Free', async () => {
    query.mockResolvedValue([
      {
        planName: 'Free',
        durationMonths: null,
        bookLimit: 0,
        editorLimit: 0,
        periodStartsAt: null,
        periodEndsAt: null,
        books: 3,
        editors: 0,
      },
    ]);

    await expect(service.getCurrent('user-1')).resolves.toMatchObject({
      current: { planName: 'Free', durationMonths: null, bookLimit: 0 },
      usage: { books: 3, editors: 0 },
    });

    expect(query).toHaveBeenCalledTimes(1);
    const [sql, params] = query.mock.calls[0] as [string, unknown[]];
    expect(params).toEqual(['user-1']);
    expect(sql).toContain('FROM publishers p WHERE p.user_id = $1');
    expect(sql).toContain('FROM editors e JOIN publishers p');
    expect(sql).not.toContain('credit_balance');
    expect(sql).toContain('FROM subscriptions s');
    expect(sql).toContain("fp.duration = 'infinity'");
  });

  it('throws 404 when the user has no publisher', async () => {
    query.mockResolvedValue([]);

    await expect(service.getCurrent('user-1')).rejects.toBeInstanceOf(
      AppException,
    );
  });
});

describe('PublisherSubscriptionService.history', () => {
  const items = [{ id: 'sub-2' }, { id: 'sub-1' }];
  const queryBuilder = {
    where: jest.fn().mockReturnThis(),
    clone: jest.fn(),
    getCount: jest.fn().mockResolvedValue(3),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue(items),
  };
  queryBuilder.clone.mockReturnValue(queryBuilder);
  const manager = {
    findOneBy: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const service = new PublisherSubscriptionService({
    manager,
  } as unknown as DataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOneBy.mockResolvedValue({ id: 'pub-1' });
  });

  it('returns 404 when the caller owns no publisher', async () => {
    manager.findOneBy.mockResolvedValue(null);

    await expect(
      service.history('user-1', { page: 1, limit: 20 }),
    ).rejects.toBeInstanceOf(AppException);
    expect(manager.createQueryBuilder).not.toHaveBeenCalled();
  });

  it("pages the caller's own subscriptions, newest first, with the price", async () => {
    await expect(
      service.history('user-1', { page: 2, limit: 2 }),
    ).resolves.toEqual({ items, page: 2, limit: 2, total: 3, totalPages: 2 });

    expect(manager.findOneBy).toHaveBeenCalledWith(expect.anything(), {
      userId: 'user-1',
    });
    expect(queryBuilder.where).toHaveBeenCalledWith(
      's.publisher_id = :publisherId',
      { publisherId: 'pub-1' },
    );
    expect(queryBuilder.addSelect).toHaveBeenCalledWith('s.price', 'price');
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      's.period_starts_at',
      'DESC',
    );
    expect(queryBuilder.offset).toHaveBeenCalledWith(2);
  });
});
