import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { activateSubscription } from '../../../src/modules/subscriptions/activate-subscription';
import { Subscription } from '../../../src/modules/subscriptions/entities/subscription.entity';
import { SubscriptionSyncService } from '../../../src/modules/subscriptions/subscription-sync.service';

jest.mock('../../../src/modules/subscriptions/activate-subscription', () => ({
  activateSubscription: jest.fn(),
}));

const builder = () => {
  const qb = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    orderBy: jest.fn(),
    limit: jest.fn(),
    update: jest.fn(),
    set: jest.fn(),
    getRawMany: jest.fn(),
    getExists: jest.fn(),
    execute: jest.fn(),
  };

  for (const key of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'orderBy',
    'limit',
    'update',
    'set',
  ] as const) {
    qb[key].mockReturnValue(qb);
  }

  return qb;
};

describe('SubscriptionSyncService', () => {
  // Thứ tự gọi createQueryBuilder: [hết hạn, tới giờ] ở dataSource.manager;
  // trong transaction: UPDATE ended hoặc kiểm tra lại gói hẹn
  const expiredQuery = builder();
  const dueQuery = builder();
  const txQuery = builder();
  const outer = { createQueryBuilder: jest.fn() };
  const manager = {
    findOne: jest.fn(),
    query: jest.fn(),
    createQueryBuilder: jest.fn(() => txQuery),
  };
  const mailQueueService = { enqueueSubscriptionExpiredNotice: jest.fn() };
  const dataSource = {
    manager: outer,
    transaction: jest.fn((run: (m: typeof manager) => unknown) => run(manager)),
  } as unknown as DataSource;
  const service = new SubscriptionSyncService(
    dataSource,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    outer.createQueryBuilder
      .mockReturnValueOnce(expiredQuery)
      .mockReturnValueOnce(dueQuery);
    expiredQuery.getRawMany.mockResolvedValue([]);
    dueQuery.getRawMany.mockResolvedValue([]);
    txQuery.execute.mockResolvedValue({ affected: 1 });
    txQuery.getExists.mockResolvedValue(true);
    manager.query.mockResolvedValue([]);
  });

  it('picks at most 500 due rows per task, oldest first', async () => {
    await service.sync();

    expect(expiredQuery.where).toHaveBeenCalledWith('s.status = :status', {
      status: 'active',
    });
    expect(expiredQuery.andWhere).toHaveBeenCalledWith(
      's.period_ends_at <= now()',
    );
    expect(expiredQuery.limit).toHaveBeenCalledWith(500);
    expect(dueQuery.where).toHaveBeenCalledWith('s.status = :status', {
      status: 'scheduled',
    });
    expect(dueQuery.andWhere).toHaveBeenCalledWith(
      's.period_starts_at <= now()',
    );
    expect(dueQuery.andWhere).toHaveBeenCalledWith(
      's.publisher_id IS NOT NULL',
    );
  });

  it('locks the publisher, then ends the expired subscription only if still due', async () => {
    expiredQuery.getRawMany.mockResolvedValue([
      { id: 'sub-1', publisherId: 'pub-1' },
    ]);

    await expect(service.sync()).resolves.toEqual({ ended: 1, activated: 0 });

    expect(manager.findOne).toHaveBeenCalledWith(Publisher, {
      where: { id: 'pub-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(txQuery.update).toHaveBeenCalledWith(Subscription);
    expect(txQuery.set).toHaveBeenCalledWith({ status: 'ended' });
    expect(txQuery.andWhere).toHaveBeenCalledWith('status = :active', {
      active: 'active',
    });
    expect(txQuery.andWhere).toHaveBeenCalledWith('period_ends_at <= now()');
  });

  describe('expired mail', () => {
    const ENDED_AT = new Date('2026-12-20T03:00:00Z');
    const NOTICE = {
      userId: 'owner-1',
      email: 'nxb@example.com',
      planName: 'Basic',
      endedAt: ENDED_AT,
      nextPlanName: null,
      nextStartsAt: null,
      bookCount: 12,
      editorCount: 2,
      freeBookLimit: 10,
      freeEditorLimit: 1,
    };

    beforeEach(() => {
      expiredQuery.getRawMany.mockResolvedValue([
        { id: 'sub-1', publisherId: 'pub-1' },
      ]);
    });

    it('emails the owner after the subscription ends', async () => {
      manager.query.mockResolvedValue([NOTICE]);

      await expect(service.sync()).resolves.toEqual({
        ended: 1,
        activated: 0,
      });

      expect(manager.query).toHaveBeenCalledWith(expect.any(String), [
        'sub-1',
        'active',
      ]);
      expect(
        mailQueueService.enqueueSubscriptionExpiredNotice,
      ).toHaveBeenCalledWith({
        userId: 'owner-1',
        email: 'nxb@example.com',
        planName: 'Basic',
        endedAt: '2026-12-20T03:00:00.000Z',
        bookCount: 12,
        editorCount: 2,
        freeBookLimit: 10,
        freeEditorLimit: 1,
      });
    });

    it('mentions a scheduled plan that starts after the gap', async () => {
      manager.query.mockResolvedValue([
        {
          ...NOTICE,
          nextPlanName: 'Advanced',
          nextStartsAt: new Date('2026-12-25T00:00:00Z'),
        },
      ]);

      await service.sync();

      expect(
        mailQueueService.enqueueSubscriptionExpiredNotice,
      ).toHaveBeenCalledWith(
        expect.objectContaining({
          nextPlanName: 'Advanced',
          nextStartsAt: '2026-12-25T00:00:00.000Z',
        }),
      );
    });

    it.each([
      ['starts right when it ends', ENDED_AT],
      ['starts before it ends', new Date('2026-12-19T00:00:00Z')],
    ])('sends nothing when the scheduled plan %s', async (_, nextStartsAt) => {
      manager.query.mockResolvedValue([
        { ...NOTICE, nextPlanName: 'Advanced', nextStartsAt },
      ]);

      await expect(service.sync()).resolves.toEqual({
        ended: 1,
        activated: 0,
      });
      expect(
        mailQueueService.enqueueSubscriptionExpiredNotice,
      ).not.toHaveBeenCalled();
    });

    it('sends nothing to a locked publisher', async () => {
      manager.query.mockResolvedValue([]);

      await service.sync();

      expect(
        mailQueueService.enqueueSubscriptionExpiredNotice,
      ).not.toHaveBeenCalled();
    });

    it('still ends the subscription when the mail cannot be queued', async () => {
      manager.query.mockResolvedValue([NOTICE]);
      mailQueueService.enqueueSubscriptionExpiredNotice.mockRejectedValueOnce(
        new Error('Redis down'),
      );

      await expect(service.sync()).resolves.toEqual({
        ended: 1,
        activated: 0,
      });
      expect(Logger.prototype.error).toHaveBeenCalledWith(
        'Không đẩy được mail gói hết hạn cho nxb@example.com: Redis down',
      );
    });
  });

  it('does not count a subscription an API changed meanwhile', async () => {
    expiredQuery.getRawMany.mockResolvedValue([
      { id: 'sub-1', publisherId: 'pub-1' },
    ]);
    txQuery.execute.mockResolvedValue({ affected: 0 });

    await expect(service.sync()).resolves.toEqual({ ended: 0, activated: 0 });
  });

  it('ends an orphan subscription (publisher deleted) without locking', async () => {
    expiredQuery.getRawMany.mockResolvedValue([
      { id: 'sub-1', publisherId: null },
    ]);

    await expect(service.sync()).resolves.toEqual({ ended: 1, activated: 0 });
    expect(manager.findOne).not.toHaveBeenCalled();
    expect(manager.query).not.toHaveBeenCalled();
  });

  it('activates a scheduled subscription that is still due after locking', async () => {
    dueQuery.getRawMany.mockResolvedValue([
      { id: 'sub-2', publisherId: 'pub-1' },
    ]);

    await expect(service.sync()).resolves.toEqual({ ended: 0, activated: 1 });

    expect(manager.findOne).toHaveBeenCalledWith(Publisher, {
      where: { id: 'pub-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(activateSubscription).toHaveBeenCalledWith(manager, 'sub-2');
  });

  it('skips a scheduled subscription cancelled or moved meanwhile', async () => {
    dueQuery.getRawMany.mockResolvedValue([
      { id: 'sub-2', publisherId: 'pub-1' },
    ]);
    txQuery.getExists.mockResolvedValue(false);

    await expect(service.sync()).resolves.toEqual({ ended: 0, activated: 0 });
    expect(activateSubscription).not.toHaveBeenCalled();
  });

  it('logs a failure and keeps going with the next subscription', async () => {
    dueQuery.getRawMany.mockResolvedValue([
      { id: 'sub-bad', publisherId: 'pub-1' },
      { id: 'sub-ok', publisherId: 'pub-2' },
    ]);
    (activateSubscription as jest.Mock)
      .mockRejectedValueOnce(new Error('deadlock'))
      .mockResolvedValueOnce(undefined);

    await expect(service.sync()).resolves.toEqual({ ended: 0, activated: 1 });
    expect(Logger.prototype.error).toHaveBeenCalledWith(
      'Không cập nhật được gói sub-bad: deadlock',
    );
  });
});
