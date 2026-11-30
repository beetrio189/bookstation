import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { RatingProgress } from '../../../src/modules/rating/rating-queue.constants';
import {
  FIRST_ID,
  RESCORE_BATCH_SIZE,
  RatingScoresService,
} from '../../../src/modules/rating/rating-scores.service';
import { Setting } from '../../../src/modules/settings/entities/setting.entity';
import { User } from '../../../src/modules/users/entities/user.entity';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';

describe('RatingScoresService', () => {
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    getRawOne: jest.fn(),
  };
  const txManager = { update: jest.fn() };
  const manager = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    find: jest.fn(),
    findOneBy: jest.fn(),
  };
  const dataSource = {
    manager,
    query: jest.fn(),
    transaction: jest.fn((run: (m: typeof txManager) => Promise<void>) =>
      run(txManager),
    ),
  };
  const mailQueueService = { enqueueRatingRecalculateAlerts: jest.fn() };
  const service = new RatingScoresService(
    dataSource as unknown as DataSource,
    mailQueueService as unknown as MailQueueService,
  );
  const saveProgress = jest.fn();

  // m, C đang lưu trong settings
  const stored = (m: number, c: number) =>
    manager.findOneBy.mockImplementation(
      (_entity: unknown, where: { key: string }) =>
        Promise.resolve({
          key: where.key,
          value: where.key === 'rating_m' ? m : c,
        }),
    );
  // Mỗi phần tử là kết quả 1 lô; lô cuối lastId null = hết sách
  const batches = (...rows: { lastId: string | null; updated: number }[]) =>
    rows.forEach((row) => dataSource.query.mockResolvedValueOnce([row]));

  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  it('computes m as total stars / total reviews and C as average reviews, rated books only', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ m: 3, c: 5 });
    stored(3, 5);

    await service.recalculate(undefined, saveProgress);

    expect(queryBuilder.select).toHaveBeenCalledWith(
      expect.stringContaining(
        'round(sum(b.rating_avg * b.rating_count) / sum(b.rating_count), 2)',
      ),
      'm',
    );
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'greatest(round(avg(b.rating_count)), 1)::int',
      'c',
    );
    expect(queryBuilder.where).toHaveBeenCalledWith('b.rating_count > 0');
  });

  it('stops without writing when no book has a review yet', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ m: null, c: null });

    await service.recalculate(undefined, saveProgress);

    expect(manager.findOneBy).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('stops without rescoring when rounded m and C are unchanged', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ m: 3.85, c: 2 });
    stored(3.85, 2);

    await service.recalculate(undefined, saveProgress);

    expect(manager.findOneBy).toHaveBeenCalledWith(Setting, {
      key: 'rating_m',
    });
    expect(manager.findOneBy).toHaveBeenCalledWith(Setting, {
      key: 'rating_c',
    });
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(dataSource.query).not.toHaveBeenCalled();
  });

  it('writes the new m and C first, then rescores batch by batch saving progress', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ m: 3.85, c: 2 });
    stored(3, 5);
    batches(
      { lastId: 'id-5000', updated: 4990 },
      { lastId: 'id-7000', updated: 1500 },
      { lastId: null, updated: 0 },
    );

    await service.recalculate(undefined, saveProgress);

    expect(txManager.update).toHaveBeenCalledWith(
      Setting,
      { key: 'rating_m' },
      { value: 3.85 },
    );
    expect(txManager.update).toHaveBeenCalledWith(
      Setting,
      { key: 'rating_c' },
      { value: 2 },
    );
    expect(dataSource.query.mock.calls.map((call) => call[1])).toEqual([
      [FIRST_ID, RESCORE_BATCH_SIZE, 3.85, 2],
      ['id-5000', RESCORE_BATCH_SIZE, 3.85, 2],
      ['id-7000', RESCORE_BATCH_SIZE, 3.85, 2],
    ]);
    expect(saveProgress.mock.calls.map((call) => call[0])).toEqual([
      { m: 3.85, c: 2, oldM: 3, oldC: 5, lastId: FIRST_ID, updated: 0 },
      { m: 3.85, c: 2, oldM: 3, oldC: 5, lastId: 'id-5000', updated: 4990 },
      { m: 3.85, c: 2, oldM: 3, oldC: 5, lastId: 'id-7000', updated: 6490 },
    ]);
  });

  it('only rescores rated books whose score actually changes', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ m: 3.85, c: 2 });
    stored(3, 5);
    batches({ lastId: null, updated: 0 });

    await service.recalculate(undefined, saveProgress);

    const sql = dataSource.query.mock.calls[0][0] as string;
    expect(sql).toContain('rating_count > 0 AND id > $1::uuid');
    expect(sql).toContain('b.rating_score <> round(');
  });

  it('a retry resumes from the saved progress without recomputing m and C', async () => {
    const progress: RatingProgress = {
      m: 3.85,
      c: 2,
      oldM: 3,
      oldC: 5,
      lastId: 'id-5000',
      updated: 4990,
    };
    batches({ lastId: null, updated: 0 });

    await service.recalculate(progress, saveProgress);

    expect(queryBuilder.getRawOne).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
    expect(dataSource.query.mock.calls[0][1]).toEqual([
      'id-5000',
      RESCORE_BATCH_SIZE,
      3.85,
      2,
    ]);
  });

  describe('giveUp (retries ran out)', () => {
    const progress: RatingProgress = {
      m: 3.85,
      c: 2,
      oldM: 3,
      oldC: 5,
      lastId: 'id-5000',
      updated: 4990,
    };
    const alert = (extra: object) => [
      {
        userId: 'admin-1',
        email: 'a1@example.com',
        failedAt: expect.any(String),
        attempts: 3,
        lastError: 'db down',
        ...extra,
      },
    ];

    beforeEach(() => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      manager.find.mockResolvedValue([
        { id: 'admin-1', notificationEmail: 'a1@example.com' },
      ]);
    });

    it('restores the old m and C so next week recalculates from scratch, then mails every admin (not moderators)', async () => {
      await service.giveUp(3, new Error('db down'), progress);

      expect(txManager.update).toHaveBeenCalledWith(
        Setting,
        { key: 'rating_m' },
        { value: 3 },
      );
      expect(txManager.update).toHaveBeenCalledWith(
        Setting,
        { key: 'rating_c' },
        { value: 5 },
      );
      expect(manager.find).toHaveBeenCalledWith(User, {
        select: { id: true, notificationEmail: true },
        where: { role: RoleCode.ADMIN },
      });
      expect(
        mailQueueService.enqueueRatingRecalculateAlerts,
      ).toHaveBeenCalledWith(
        alert({
          progress: {
            m: 3.85,
            c: 2,
            oldM: 3,
            oldC: 5,
            updated: 4990,
            restored: true,
          },
        }),
      );
    });

    it('still mails, flagged as not restored, when restoring fails', async () => {
      txManager.update.mockRejectedValueOnce(new Error('db down'));

      await service.giveUp(3, new Error('db down'), progress);

      expect(
        mailQueueService.enqueueRatingRecalculateAlerts,
      ).toHaveBeenCalledWith(
        alert({
          progress: expect.objectContaining({ restored: false }),
        }),
      );
    });

    it('has nothing to restore when it failed before writing new m and C', async () => {
      await service.giveUp(3, new Error('db down'), undefined);

      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(
        mailQueueService.enqueueRatingRecalculateAlerts,
      ).toHaveBeenCalledWith(alert({}));
    });
  });
});
