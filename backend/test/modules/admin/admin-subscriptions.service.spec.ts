import { DataSource } from 'typeorm';
import { AdminSubscriptionsService } from '../../../src/modules/admin/admin-subscriptions.service';
import { GrantSubscriptionDto } from '../../../src/modules/admin/dto/grant-subscription.dto';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { Subscription } from '../../../src/modules/subscriptions/entities/subscription.entity';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('AdminSubscriptionsService.grant', () => {
  const now = new Date('2026-12-02T03:00:00.000Z');
  const startsAt = new Date('2026-12-05T01:00:00.000Z');
  const endsAt = new Date('2027-06-05T01:00:00.000Z');
  const plan = {
    name: 'Basic',
    duration: '6 mons',
    durationMonths: 6,
    bookLimit: 100,
    editorLimit: 2,
    featuredWeight: 3,
    isFree: false,
    startsAt,
    endsAt,
    now,
  };

  const scheduled = {
    id: 'sub-later',
    planName: 'Pro',
    periodStartsAt: new Date('2027-01-01T00:00:00.000Z'),
    periodEndsAt: new Date('2027-07-01T00:00:00.000Z'),
  };
  const publisher = { id: 'pub-1', publisherName: 'NXB A' };
  const active = {
    id: 'sub-running',
    periodStartsAt: new Date('2026-06-01T00:00:00.000Z'),
    periodEndsAt: new Date('2027-01-01T00:00:00.000Z'),
  };
  const withSubscriptions = (
    current: { active?: typeof active; scheduled?: typeof scheduled } = {},
  ) =>
    manager.findOne.mockImplementation(
      (entity: unknown, options: { where: { status?: string } }) =>
        Promise.resolve(
          entity === Publisher
            ? publisher
            : ((options.where.status === 'active'
                ? current.active
                : current.scheduled) ?? null),
        ),
    );

  const getRawOne = jest.fn();
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getRawOne,
  };
  const manager = {
    findOne: jest.fn(),
    findOneByOrFail: jest.fn(() =>
      Promise.resolve({ publisherId: 'pub-1', periodStartsAt: now }),
    ),
    findOneOrFail: jest.fn().mockResolvedValue({ name: 'KDV 1' }),
    createQueryBuilder: jest.fn(() => queryBuilder),
    update: jest.fn(),
    create: jest.fn((_entity: unknown, data: object) => data),
    save: jest.fn((data: object) =>
      Promise.resolve({ id: 'sub-new', createdAt: now, ...data }),
    ),
    insert: jest.fn(),
  };
  const dataSource = {
    transaction: jest.fn((run: (m: typeof manager) => unknown) => run(manager)),
  } as unknown as DataSource;
  const service = new AdminSubscriptionsService(dataSource);

  const dto = (overrides: Partial<GrantSubscriptionDto> = {}) =>
    ({
      planId: 'plan-1',
      startsAt: '2026-12-05T08:00:00+07:00',
      price: 250000,
      note: 'Hóa đơn 12/2026',
      ...overrides,
    }) as GrantSubscriptionDto;

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now, doNotFake: ['nextTick', 'setImmediate'] });
    withSubscriptions();
    getRawOne.mockResolvedValue(plan);
  });

  afterEach(() => jest.useRealTimers());

  it('rejects a start more than 5 minutes in the past before touching the DB', async () => {
    await expect(
      service.grant(
        'mod-1',
        'pub-1',
        dto({ startsAt: '2026-12-02T09:54:00+07:00' }),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SUBSCRIPTION_START_IN_PAST.code });
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('accepts a start up to 5 minutes late (DB clamps it to now)', async () => {
    await service.grant(
      'mod-1',
      'pub-1',
      dto({ startsAt: '2026-12-02T09:56:00+07:00' }),
    );

    expect(manager.save).toHaveBeenCalled();
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'GREATEST(CAST(:startsAt AS timestamptz), statement_timestamp())',
      'startsAt',
    );
  });

  it.each([
    [
      'publisher',
      () => manager.findOne.mockResolvedValue(null),
      ERRORS.NOT_FOUND,
    ],
    [
      'plan',
      () => getRawOne.mockResolvedValue(undefined),
      ERRORS.PLAN_NOT_FOUND,
    ],
    [
      'free plan',
      () =>
        getRawOne.mockResolvedValue({
          ...plan,
          isFree: true,
          durationMonths: null,
        }),
      ERRORS.PLAN_NOT_GRANTABLE,
    ],
  ])(
    'fails when %s is missing / not grantable',
    async (_name, arrange, error) => {
      arrange();

      await expect(
        service.grant('mod-1', 'pub-1', dto()),
      ).rejects.toMatchObject({
        code: error.code,
      });
      expect(manager.save).not.toHaveBeenCalled();
    },
  );

  it('locks the publisher row', async () => {
    await service.grant('mod-1', 'pub-1', dto());

    expect(manager.findOne).toHaveBeenCalledWith(expect.anything(), {
      where: { id: 'pub-1' },
      lock: { mode: 'pessimistic_write' },
    });
  });

  it.each([
    ['later', startsAt],
    ['now', now],
  ])(
    'returns 409 when a scheduled subscription exists (new one starts %s)',
    async (_name, start) => {
      withSubscriptions({ active, scheduled });
      getRawOne.mockResolvedValue({ ...plan, startsAt: start });

      await expect(
        service.grant('mod-1', 'pub-1', dto()),
      ).rejects.toMatchObject({
        code: ERRORS.SCHEDULED_SUBSCRIPTION_EXISTS.code,
      });
      expect(manager.update).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    },
  );

  it('saves a later start as scheduled without touching the running subscription, and logs', async () => {
    withSubscriptions({ active });

    await expect(service.grant('mod-1', 'pub-1', dto())).resolves.toEqual({
      id: 'sub-new',
      planName: 'Basic',
      durationMonths: 6,
      price: 250000,
      bookLimit: 100,
      editorLimit: 2,
      periodStartsAt: startsAt,
      periodEndsAt: endsAt,
      createdAt: now,
    });

    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.create).toHaveBeenCalledWith(Subscription, {
      publisherId: 'pub-1',
      planId: 'plan-1',
      publisherName: 'NXB A',
      planName: 'Basic',
      duration: '6 mons',
      bookLimit: 100,
      editorLimit: 2,
      featuredWeight: 3,
      price: 250000,
      status: 'scheduled',
      periodStartsAt: startsAt,
      periodEndsAt: endsAt,
    });
    expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
      actorId: 'mod-1',
      actorName: 'KDV 1',
      actionType: SystemActionType.SUBSCRIPTION_GRANT,
      targetId: 'pub-1',
      targetName: 'NXB A – Basic 6 tháng (05/12/2026 08:00 → 05/06/2027 08:00)',
      note: 'Hóa đơn 12/2026',
    });
  });

  it('activates right away when the new one starts now, ending the running one first', async () => {
    withSubscriptions({ active });
    getRawOne.mockResolvedValue({ ...plan, startsAt: now });

    await service.grant('mod-1', 'pub-1', dto());

    expect(manager.create).toHaveBeenCalledWith(
      Subscription,
      expect.objectContaining({ status: 'scheduled' }),
    );
    expect(manager.update.mock.calls).toEqual([
      [Subscription, 'sub-running', { status: 'ended', periodEndsAt: now }],
      [Subscription, 'sub-new', { status: 'active' }],
    ]);
  });

  it('keeps the end date of an active subscription that already expired', async () => {
    const periodEndsAt = new Date('2026-12-01T00:00:00.000Z');
    withSubscriptions({ active: { ...active, periodEndsAt } });
    getRawOne.mockResolvedValue({ ...plan, startsAt: now });

    await service.grant('mod-1', 'pub-1', dto());

    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-running', {
      status: 'ended',
      periodEndsAt,
    });
  });

  it('only activates the new one when nothing is running', async () => {
    getRawOne.mockResolvedValue({ ...plan, startsAt: now });

    await service.grant('mod-1', 'pub-1', dto());

    expect(manager.update.mock.calls).toEqual([
      [Subscription, 'sub-new', { status: 'active' }],
    ]);
  });
});

describe('AdminSubscriptionsService.list', () => {
  const items = [{ id: 'sub-2' }, { id: 'sub-1' }];
  const queryBuilder = {
    where: jest.fn().mockReturnThis(),
    clone: jest.fn(),
    getCount: jest.fn().mockResolvedValue(45),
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
    existsBy: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const service = new AdminSubscriptionsService({
    manager,
  } as unknown as DataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    manager.existsBy.mockResolvedValue(true);
  });

  it('returns 404 when the publisher does not exist', async () => {
    manager.existsBy.mockResolvedValue(false);

    await expect(
      service.list('pub-x', { page: 1, limit: 20 }),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    expect(manager.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('pages by offset, newest first, with status as stored', async () => {
    await expect(
      service.list('pub-1', { page: 3, limit: 20 }),
    ).resolves.toEqual({ items, page: 3, limit: 20, total: 45, totalPages: 3 });

    expect(queryBuilder.where).toHaveBeenCalledWith(
      's.publisher_id = :publisherId',
      { publisherId: 'pub-1' },
    );
    expect(queryBuilder.addSelect).toHaveBeenCalledWith('s.status', 'status');
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      's.period_starts_at',
      'DESC',
    );
    expect(queryBuilder.offset).toHaveBeenCalledWith(40);
    expect(queryBuilder.limit).toHaveBeenCalledWith(20);
  });
});

describe('AdminSubscriptionsService.cancel', () => {
  const row = {
    planName: 'Pro',
    durationMonths: 6,
    status: 'scheduled',
    periodStartsAt: new Date('2027-04-01T01:00:00.000Z'),
    periodEndsAt: new Date('2027-10-01T01:00:00.000Z'),
  };
  const getRawOne = jest.fn();
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawOne,
  };
  const manager = {
    findOne: jest.fn(),
    findOneOrFail: jest.fn().mockResolvedValue({ name: 'KDV 1' }),
    createQueryBuilder: jest.fn(() => queryBuilder),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((run: (m: typeof manager) => unknown) => run(manager)),
  } as unknown as DataSource;
  const service = new AdminSubscriptionsService(dataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOne.mockImplementation((entity: unknown) =>
      Promise.resolve(
        entity === Publisher
          ? { id: 'pub-1', publisherName: 'NXB A' }
          : { id: 'sub-1', publisherId: 'pub-1' },
      ),
    );
    getRawOne.mockResolvedValue(row);
  });

  it.each([
    ['subscription is missing', null],
    ['its publisher was deleted', { id: 'sub-1', publisherId: null }],
  ])('returns 404 when the %s', async (_name, found) => {
    manager.findOne.mockResolvedValueOnce(found);

    await expect(
      service.cancel('mod-1', 'sub-1', { note: 'x' }),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('locks the publisher row before reading the subscription again', async () => {
    await service.cancel('mod-1', 'sub-1', { note: 'x' });

    expect(manager.findOne).toHaveBeenCalledWith(Publisher, {
      where: { id: 'pub-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      's.publisher_id = :publisherId',
      { publisherId: 'pub-1' },
    );
  });

  it.each(['active', 'ended', 'cancelled'])(
    'returns 409 for a %s subscription without writing',
    async (status) => {
      getRawOne.mockResolvedValue({ ...row, status });

      await expect(
        service.cancel('mod-1', 'sub-1', { note: 'x' }),
      ).rejects.toMatchObject({
        code: ERRORS.SUBSCRIPTION_NOT_CANCELLABLE.code,
      });
      expect(manager.update).not.toHaveBeenCalled();
      expect(manager.insert).not.toHaveBeenCalled();
    },
  );

  it('marks a scheduled subscription cancelled and logs it', async () => {
    await expect(
      service.cancel('mod-1', 'sub-1', { note: 'Cấp nhầm' }),
    ).resolves.toEqual({});

    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-1', {
      status: 'cancelled',
    });
    expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
      actorId: 'mod-1',
      actorName: 'KDV 1',
      actionType: SystemActionType.SUBSCRIPTION_DELETION,
      targetId: 'pub-1',
      targetName: 'NXB A – Pro 6 tháng (01/04/2027 08:00 → 01/10/2027 08:00)',
      note: 'Cấp nhầm',
    });
  });
});

describe('AdminSubscriptionsService.update', () => {
  const now = new Date('2026-12-03T03:00:00.000Z');
  const row = {
    id: 'sub-1',
    planName: 'Pro',
    durationMonths: 6,
    bookLimit: 500,
    editorLimit: 5,
    price: 900000,
    status: 'scheduled',
    periodStartsAt: new Date('2027-04-01T01:00:00.000Z'),
    periodEndsAt: new Date('2027-10-01T01:00:00.000Z'),
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
  };
  const getRawOne = jest.fn();
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getRawOne,
  };
  const manager = {
    findOne: jest.fn(),
    findOneByOrFail: jest.fn(() =>
      Promise.resolve({ publisherId: 'pub-1', periodStartsAt: now }),
    ),
    findOneOrFail: jest.fn().mockResolvedValue({ name: 'KDV 1' }),
    createQueryBuilder: jest.fn(() => queryBuilder),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((run: (m: typeof manager) => unknown) => run(manager)),
  } as unknown as DataSource;
  const service = new AdminSubscriptionsService(dataSource);
  const dto = (startsAt: string, endsAt: string) => ({
    startsAt,
    endsAt,
    note: 'Sửa kỳ',
  });
  const withRow = (overrides: object = {}) =>
    getRawOne.mockImplementation(() => {
      const [params] = queryBuilder.setParameters.mock.calls[0] as [
        { startsAt: string; endsAt: string },
      ];
      const greatest = (value: string) =>
        new Date(Math.max(new Date(value).getTime(), now.getTime()));

      return Promise.resolve({
        ...row,
        newStartsAt: greatest(params.startsAt),
        newEndsAt: greatest(params.endsAt),
        now,
        ...overrides,
      });
    });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now, doNotFake: ['nextTick', 'setImmediate'] });
    manager.findOne.mockImplementation(
      (entity: unknown, options: { where: { status?: string } }) =>
        Promise.resolve(
          entity === Publisher
            ? { id: 'pub-1', publisherName: 'NXB A' }
            : options.where.status
              ? null
              : { id: 'sub-1', publisherId: 'pub-1' },
        ),
    );
    withRow();
  });

  afterEach(() => jest.useRealTimers());

  it('rejects an end more than 5 minutes in the past before touching the DB', async () => {
    await expect(
      service.update(
        'mod-1',
        'sub-1',
        dto('2027-04-01T08:00:00+07:00', '2026-12-03T09:54:00+07:00'),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SUBSCRIPTION_END_IN_PAST.code });
    expect(manager.findOne).not.toHaveBeenCalled();
  });

  it('returns 404 when the publisher of the subscription was deleted', async () => {
    manager.findOne.mockResolvedValueOnce({ id: 'sub-1', publisherId: null });

    await expect(
      service.update(
        'mod-1',
        'sub-1',
        dto('2027-04-01T08:00:00+07:00', '2027-07-01T08:00:00+07:00'),
      ),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
  });

  it.each(['ended', 'cancelled'])(
    'returns 409 for a %s subscription',
    async (status) => {
      withRow({ status });

      await expect(
        service.update(
          'mod-1',
          'sub-1',
          dto('2027-04-01T08:00:00+07:00', '2027-07-01T08:00:00+07:00'),
        ),
      ).rejects.toMatchObject({ code: ERRORS.SUBSCRIPTION_NOT_EDITABLE.code });
      expect(manager.update).not.toHaveBeenCalled();
    },
  );

  it('rejects a scheduled start more than 5 minutes in the past', async () => {
    await expect(
      service.update(
        'mod-1',
        'sub-1',
        dto('2026-12-03T09:54:00+07:00', '2027-07-01T08:00:00+07:00'),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SUBSCRIPTION_START_IN_PAST.code });
  });

  it('rejects an end that is not after the start', async () => {
    await expect(
      service.update(
        'mod-1',
        'sub-1',
        dto('2027-04-01T08:00:00+07:00', '2027-04-01T08:00:00+07:00'),
      ),
    ).rejects.toMatchObject({
      code: ERRORS.SUBSCRIPTION_END_BEFORE_START.code,
    });
  });

  it('returns the subscription without writing when nothing changes', async () => {
    await expect(
      service.update(
        'mod-1',
        'sub-1',
        dto('2027-04-01T08:00:00+07:00', '2027-10-01T08:00:00+07:00'),
      ),
    ).resolves.toEqual(row);
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('moves both dates of a scheduled subscription and logs old ⇒ new', async () => {
    const result = await service.update(
      'mod-1',
      'sub-1',
      dto('2027-05-01T08:00:00+07:00', '2027-07-01T08:00:00+07:00'),
    );

    expect(result).toMatchObject({
      status: 'scheduled',
      periodStartsAt: new Date('2027-05-01T01:00:00.000Z'),
      periodEndsAt: new Date('2027-07-01T01:00:00.000Z'),
    });
    expect(manager.update).toHaveBeenCalledTimes(1);
    expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
      actorId: 'mod-1',
      actorName: 'KDV 1',
      actionType: SystemActionType.SUBSCRIPTION_UPDATE,
      targetId: 'pub-1',
      targetName:
        'NXB A – Pro 6 tháng (01/04/2027 08:00 → 01/10/2027 08:00) ⇒ (01/05/2027 08:00 → 01/07/2027 08:00)',
      note: 'Sửa kỳ',
    });
  });

  it('activates a scheduled subscription whose start becomes now', async () => {
    const result = await service.update(
      'mod-1',
      'sub-1',
      dto('2026-12-03T09:58:00+07:00', '2027-07-01T08:00:00+07:00'),
    );

    expect(result).toMatchObject({ status: 'active', periodStartsAt: now });
    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-1', {
      status: 'active',
    });
  });

  it('ignores startsAt for an active subscription and ends it when the end becomes now', async () => {
    withRow({
      status: 'active',
      periodStartsAt: new Date('2026-06-01T00:00:00.000Z'),
      periodEndsAt: new Date('2027-06-01T00:00:00.000Z'),
    });

    const result = await service.update(
      'mod-1',
      'sub-1',
      dto('2030-01-01T00:00:00Z', '2026-12-03T09:58:00+07:00'),
    );

    expect(result).toMatchObject({
      status: 'ended',
      periodStartsAt: new Date('2026-06-01T00:00:00.000Z'),
      periodEndsAt: now,
    });
    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-1', {
      status: 'ended',
    });
  });
});
