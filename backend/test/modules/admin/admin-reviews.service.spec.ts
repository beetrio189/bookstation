import { Repository } from 'typeorm';
import { AdminReviewsService } from '../../../src/modules/admin/admin-reviews.service';
import { BookReview } from '../../../src/modules/books/entities/book-review.entity';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { TrainingSample } from '../../../src/modules/training-samples/entities/training-sample.entity';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { TrainingSampleLabel } from '../../../src/utils/enums/training-sample-label.enum';

const REVIEW = {
  id: 'review-1',
  bookId: 'book-1',
  rating: 1,
  comment: 'đồ ngu',
  userId: 'reader-1',
  userName: 'Độc giả A',
  notificationEmail: 'a@example.com',
  notificationEmailVerified: true,
  bookTitle: 'Dế Mèn',
};

describe('AdminReviewsService', () => {
  const queryBuilder = { getRawOne: jest.fn() } as Record<string, jest.Mock>;
  for (const method of [
    'innerJoin',
    'select',
    'addSelect',
    'where',
    'setLock',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    findOneOrFail: jest.fn(),
    delete: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    query: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
    transaction: jest.fn(),
  };
  manager.transaction.mockImplementation(
    (work: (m: typeof manager) => unknown) => work(manager),
  );
  const mailQueueService = { enqueueReviewDeletedEmail: jest.fn() };
  const service = new AdminReviewsService(
    { manager } as unknown as Repository<BookReview>,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOneOrFail.mockResolvedValue({ name: 'KDV' });
    manager.query.mockResolvedValue([
      [
        {
          ratingAvg: 4,
          ratingCount: 1,
          ratingScore: 3.9,
          publisherId: 'publisher-1',
        },
      ],
      1,
    ]);
  });

  it('locks the review, deletes it, subtracts the rating, logs, then emails the author', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(REVIEW);

    await expect(
      service.remove('kdv-1', 'review-1', {
        label: 'other',
        note: 'Lời lẽ thô tục',
      }),
    ).resolves.toEqual({});

    expect(queryBuilder.setLock).toHaveBeenCalledWith(
      'pessimistic_write',
      undefined,
      ['review'],
    );
    expect(manager.delete).toHaveBeenCalledWith(BookReview, {
      id: 'review-1',
    });
    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE books b'),
      ['book-1', -1, -1],
    );
    expect(manager.update).toHaveBeenCalledWith(
      Publisher,
      { id: 'publisher-1' },
      expect.any(Object),
    );
    expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
      actorId: 'kdv-1',
      actorName: 'KDV',
      actionType: SystemActionType.REVIEW_DELETION,
      targetId: 'review-1',
      targetName: 'Độc giả A tại Dế Mèn',
      note: 'Lời lẽ thô tục',
    });
    expect(mailQueueService.enqueueReviewDeletedEmail).toHaveBeenCalledWith({
      userId: 'reader-1',
      email: 'a@example.com',
      bookTitle: 'Dế Mèn',
      reason: 'Lời lẽ thô tục',
    });
    expect(manager.insert).not.toHaveBeenCalledWith(
      TrainingSample,
      expect.anything(),
    );
  });

  it('copies the comment into training_samples and tags the log note for OFFENSIVE/HATE', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(REVIEW);

    await service.remove('kdv-1', 'review-1', {
      label: TrainingSampleLabel.HATE,
      note: 'Công kích người khác',
    });

    expect(manager.insert).toHaveBeenCalledWith(TrainingSample, {
      content: 'đồ ngu',
      label: TrainingSampleLabel.HATE,
    });
    expect(manager.delete).toHaveBeenCalled();
    expect(manager.insert).toHaveBeenCalledWith(
      SystemLog,
      expect.objectContaining({ note: '[HATE] Công kích người khác' }),
    );
    expect(mailQueueService.enqueueReviewDeletedEmail).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'Công kích người khác' }),
    );
  });

  it('rejects OFFENSIVE/HATE when the review has no comment', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({ ...REVIEW, comment: null });

    await expect(
      service.remove('kdv-1', 'review-1', {
        label: TrainingSampleLabel.OFFENSIVE,
        note: 'x',
      }),
    ).rejects.toMatchObject({ code: 5009 });
    expect(manager.delete).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('does not email an unverified address', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({
      ...REVIEW,
      notificationEmailVerified: false,
    });

    await service.remove('kdv-1', 'review-1', { label: 'other', note: 'x' });

    expect(manager.delete).toHaveBeenCalled();
    expect(mailQueueService.enqueueReviewDeletedEmail).not.toHaveBeenCalled();
  });

  it('returns 404 when the review does not exist', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(undefined);

    await expect(
      service.remove('kdv-1', 'review-1', { label: 'other', note: 'x' }),
    ).rejects.toMatchObject({ code: 1003 });
    expect(manager.delete).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });
});
