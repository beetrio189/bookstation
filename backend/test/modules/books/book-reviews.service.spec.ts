import { DataSource, QueryFailedError } from 'typeorm';
import { BookReviewsService } from '../../../src/modules/books/book-reviews.service';
import { BookReviewSort } from '../../../src/modules/books/dto/book-reviews.query';
import { ModerationQueueService } from '../../../src/modules/moderation/moderation-queue.service';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('BookReviewsService', () => {
  const queryBuilder = {
    getRawMany: jest.fn(),
    getRawOne: jest.fn(),
    getExists: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
    'andWhere',
    'orderBy',
    'limit',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const manager = {
    findOne: jest.fn(),
    query: jest.fn(),
    create: jest.fn((_entity: unknown, values: object) => values),
    save: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const moderationQueueService = { enqueueReviewCheck: jest.fn() };
  const service = new BookReviewsService(
    {
      manager,
      transaction: jest.fn((work: (m: typeof manager) => unknown) =>
        work(manager),
      ),
    } as unknown as DataSource,
    moderationQueueService as unknown as ModerationQueueService,
  );

  const bookId = '00000000-0000-7000-8000-00000000b00c';
  const createdAt = new Date('2026-11-30T01:00:00Z');
  const rowOf = (i: number) => ({
    id: `0000000${i}-0000-7000-8000-000000000000`,
    rating: 5,
    comment: `Hay ${i}`,
    createdAt,
    updatedAt: createdAt,
    userId: `0000000${i}-0000-7000-8000-00000000a5e7`,
    userName: `Độc giả ${i}`,
    userAvatarPublicId: null,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    queryBuilder.getRawOne.mockResolvedValue({
      status: 'active',
      publisherStatus: 'active',
    });
    queryBuilder.getExists.mockResolvedValue(false);
  });

  it('returns 10 newest commented reviews and the id of the 10th when there are more', async () => {
    queryBuilder.getRawMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => rowOf(i)),
    );

    const page = await service.list(bookId, {});

    expect(page.reviews).toHaveLength(10);
    expect(page.reviews[0]).toEqual({
      id: '00000000-0000-7000-8000-000000000000',
      rating: 5,
      comment: 'Hay 0',
      createdAt,
      updatedAt: createdAt,
      user: {
        id: '00000000-0000-7000-8000-00000000a5e7',
        name: 'Độc giả 0',
        avatarPublicId: null,
      },
    });
    expect(page.next).toEqual({
      afterId: '00000009-0000-7000-8000-000000000000',
    });
    expect(queryBuilder.where).toHaveBeenCalledWith('r.book_id = :bookId', {
      bookId,
    });
    expect(queryBuilder.andWhere).toHaveBeenCalledTimes(1);
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.comment IS NOT NULL');
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('r.id', 'DESC');
    expect(queryBuilder.limit).toHaveBeenCalledWith(11);
  });

  it('filters by rating and reads after the given id, newest first', async () => {
    queryBuilder.getRawMany.mockResolvedValue([rowOf(1)]);

    const page = await service.list(bookId, {
      sort: BookReviewSort.NEWEST,
      rating: 3,
      afterId: '00000009-0000-7000-8000-000000000000',
    });

    expect(page.next).toBeUndefined();
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.rating = :rating', {
      rating: 3,
    });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.id < :afterId', {
      afterId: '00000009-0000-7000-8000-000000000000',
    });
  });

  it('reads oldest first after the given id', async () => {
    queryBuilder.getRawMany.mockResolvedValue([]);

    const page = await service.list(bookId, {
      sort: BookReviewSort.OLDEST,
      afterId: '00000001-0000-7000-8000-000000000000',
    });

    expect(page).toEqual({ reviews: [] });
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('r.id', 'ASC');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.id > :afterId', {
      afterId: '00000001-0000-7000-8000-000000000000',
    });
  });

  describe('findOne', () => {
    it('returns one review of the book, even a star-only one', async () => {
      queryBuilder.getRawOne
        .mockResolvedValueOnce({ status: 'active', publisherStatus: 'active' })
        .mockResolvedValueOnce({ ...rowOf(1), comment: null });

      await expect(
        service.findOne(bookId, '00000001-0000-7000-8000-000000000000'),
      ).resolves.toEqual({
        id: '00000001-0000-7000-8000-000000000000',
        rating: 5,
        comment: null,
        createdAt,
        updatedAt: createdAt,
        user: {
          id: '00000001-0000-7000-8000-00000000a5e7',
          name: 'Độc giả 1',
          avatarPublicId: null,
        },
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'r.book_id = :bookId',
        { bookId },
      );
      expect(queryBuilder.andWhere).not.toHaveBeenCalledWith(
        'r.comment IS NOT NULL',
      );
    });

    it('returns 404 when the review is gone or belongs to another book', async () => {
      queryBuilder.getRawOne
        .mockResolvedValueOnce({ status: 'active', publisherStatus: 'active' })
        .mockResolvedValueOnce(undefined);

      await expect(
        service.findOne(bookId, '00000001-0000-7000-8000-000000000000'),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    });

    it('returns BOOK_HIDDEN for a hidden book', async () => {
      queryBuilder.getRawOne.mockResolvedValueOnce({
        status: 'hidden',
        publisherStatus: 'active',
      });

      await expect(
        service.findOne(bookId, '00000001-0000-7000-8000-000000000000'),
      ).rejects.toMatchObject({ code: ERRORS.BOOK_HIDDEN.code });
    });
  });

  describe('findMine', () => {
    const userId = '00000000-0000-7000-8000-00000000a5e7';

    it("returns the reader's own review, including a star-only one", async () => {
      const review = {
        id: '00000001-0000-7000-8000-000000000000',
        rating: 4,
        comment: null,
        createdAt,
        updatedAt: createdAt,
      };
      manager.findOne.mockResolvedValue(review);

      await expect(service.findMine(userId, bookId)).resolves.toEqual(review);
      expect(manager.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ where: { userId, bookId } }),
      );
    });

    it('returns {} when the reader has not reviewed the book', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.findMine(userId, bookId)).resolves.toEqual({});
    });
  });

  it('throws NOT_FOUND without listing when the book does not exist', async () => {
    queryBuilder.getRawOne.mockResolvedValue(undefined);

    await expect(service.list(bookId, {})).rejects.toMatchObject({
      code: ERRORS.NOT_FOUND.code,
    });
    expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
  });

  describe.each([
    ['the book is hidden', { status: 'hidden', publisherStatus: 'active' }],
    [
      'the publisher is suspended',
      { status: 'active', publisherStatus: 'suspended' },
    ],
  ])('when %s', (_, statuses) => {
    const userId = '00000000-0000-7000-8000-00000000a5e7';

    beforeEach(() => queryBuilder.getRawOne.mockResolvedValue(statuses));

    it.each([
      ['list', () => service.list(bookId, {})],
      ['findMine', () => service.findMine(userId, bookId)],
      ['create', () => service.create(userId, bookId, { rating: 5 })],
      ['update', () => service.update(userId, bookId, { rating: 5 })],
    ])('%s throws BOOK_HIDDEN and touches nothing', async (_name, call) => {
      await expect(call()).rejects.toMatchObject({
        code: ERRORS.BOOK_HIDDEN.code,
      });
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
      expect(manager.findOne).not.toHaveBeenCalled();
      expect(manager.query).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('remove still works', async () => {
      const book = { ratingAvg: 0, ratingCount: 0, ratingScore: 0 };
      manager.findOne.mockResolvedValueOnce({ id: bookId, rating: 4 });
      manager.query.mockResolvedValue([[book], 1]);

      await expect(service.remove(userId, bookId)).resolves.toEqual({ book });
    });
  });

  describe('create', () => {
    const userId = '00000000-0000-7000-8000-00000000a5e7';
    const book = { ratingAvg: 4.5, ratingCount: 2, ratingScore: 3.86 };

    it('adds the stars to the book and the publisher count, saves the review and returns the new rating', async () => {
      manager.query.mockResolvedValue([[{ ...book, publisherId: 'pub-1' }], 1]);
      manager.save.mockImplementation((review: object) =>
        Promise.resolve({
          ...review,
          id: '00000001-0000-7000-8000-000000000000',
          createdAt,
          updatedAt: createdAt,
        }),
      );

      const saved = await service.create(userId, bookId, {
        rating: 5,
        comment: 'Hay',
      });

      expect(manager.query).toHaveBeenCalledWith(expect.any(String), [
        bookId,
        5,
        1,
      ]);
      const [entity, where, values] = manager.update.mock.calls[0] as [
        unknown,
        object,
        { ratingCount: () => string; updatedAt: () => string },
      ];
      expect([entity, where]).toEqual([Publisher, { id: 'pub-1' }]);
      expect(values.ratingCount()).toBe('rating_count + 1');
      expect(values.updatedAt()).toBe('updated_at');
      expect(manager.save).toHaveBeenCalledWith({
        userId,
        bookId,
        rating: 5,
        comment: 'Hay',
      });
      expect(saved).toEqual({
        review: {
          id: '00000001-0000-7000-8000-000000000000',
          rating: 5,
          comment: 'Hay',
          createdAt,
          updatedAt: createdAt,
        },
        book,
      });
      expect(moderationQueueService.enqueueReviewCheck).toHaveBeenCalledWith(
        saved.review,
      );
    });

    it('stores an empty comment as null', async () => {
      manager.query.mockResolvedValue([[book], 1]);
      manager.save.mockImplementation((review: object) =>
        Promise.resolve(review),
      );

      await service.create(userId, bookId, { rating: 3, comment: '' });

      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ comment: null }),
      );
    });

    it('throws NOT_FOUND when the book does not exist', async () => {
      manager.query.mockResolvedValue([[], 0]);

      await expect(
        service.create(userId, bookId, { rating: 5 }),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('throws REVIEW_ALREADY_EXISTS when the reader already reviewed the book', async () => {
      manager.query.mockResolvedValue([[book], 1]);
      manager.save.mockRejectedValue(
        new QueryFailedError(
          'INSERT',
          [],
          Object.assign(new Error(), { code: '23505' }),
        ),
      );

      await expect(
        service.create(userId, bookId, { rating: 5 }),
      ).rejects.toMatchObject({ code: ERRORS.REVIEW_ALREADY_EXISTS.code });
    });
  });

  describe('update', () => {
    const userId = '00000000-0000-7000-8000-00000000a5e7';
    const book = { ratingAvg: 4, ratingCount: 2, ratingScore: 3.43 };
    const existing = () => ({
      id: '00000001-0000-7000-8000-000000000000',
      userId,
      bookId,
      rating: 5,
      comment: 'Hay' as string | null,
      createdAt,
      updatedAt: createdAt,
    });

    it('applies the star difference to the book and saves the review', async () => {
      manager.findOne.mockResolvedValueOnce(existing());
      manager.query.mockResolvedValue([[book], 1]);
      manager.save.mockImplementation((review: object) =>
        Promise.resolve(review),
      );

      const saved = await service.update(userId, bookId, {
        rating: 3,
        comment: 'Bình thường',
      });

      expect(manager.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          where: { userId, bookId },
          lock: { mode: 'pessimistic_write' },
        }),
      );
      expect(manager.query).toHaveBeenCalledWith(expect.any(String), [
        bookId,
        -2,
        0,
      ]);
      expect(manager.update).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ rating: 3, comment: 'Bình thường' }),
      );
      expect(saved.book).toEqual(book);
      expect(saved.review).toMatchObject({ rating: 3, comment: 'Bình thường' });
      expect(moderationQueueService.enqueueReviewCheck).toHaveBeenCalledWith(
        saved.review,
      );
    });

    it('only reads the book rating when the stars stay the same', async () => {
      manager.findOne
        .mockResolvedValueOnce(existing())
        .mockResolvedValueOnce(book);
      manager.save.mockImplementation((review: object) =>
        Promise.resolve(review),
      );

      const saved = await service.update(userId, bookId, { rating: 5 });

      expect(manager.query).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ rating: 5, comment: null }),
      );
      expect(saved.book).toEqual(book);
    });

    it('still saves an unchanged review (updatedAt moves) without touching the book score', async () => {
      manager.findOne
        .mockResolvedValueOnce(existing())
        .mockResolvedValueOnce(book);

      const saved = await service.update(userId, bookId, {
        rating: 5,
        comment: 'Hay',
      });

      expect(manager.query).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ rating: 5, comment: 'Hay' }),
      );
      expect(saved.review.updatedAt).not.toBe(createdAt);
    });

    it('throws NOT_FOUND when the reader has not reviewed the book', async () => {
      manager.findOne.mockResolvedValueOnce(null);

      await expect(
        service.update(userId, bookId, { rating: 4 }),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe.each(['create', 'update'] as const)(
    'banned words on %s',
    (method) => {
      const userId = '00000000-0000-7000-8000-00000000a5e7';

      it('rejects the comment before touching the book rating', async () => {
        queryBuilder.getExists.mockResolvedValue(true);

        await expect(
          service[method](userId, bookId, { rating: 1, comment: 'ĐỒ-NGU!!' }),
        ).rejects.toMatchObject({ code: ERRORS.REVIEW_COMMENT_BLOCKED.code });

        expect(queryBuilder.where).toHaveBeenCalledWith(
          "strpos(:text, ' ' || banned.word || ' ') > 0",
          { text: ' đồ ngu ' },
        );
        expect(manager.query).not.toHaveBeenCalled();
        expect(manager.save).not.toHaveBeenCalled();
      });
    },
  );

  describe('remove', () => {
    const userId = '00000000-0000-7000-8000-00000000a5e7';
    const review = {
      id: '00000001-0000-7000-8000-000000000000',
      userId,
      bookId,
      rating: 4,
    };

    it('deletes the review and takes its stars and count off the book and the publisher', async () => {
      const book = { ratingAvg: 0, ratingCount: 0, ratingScore: 0 };
      manager.findOne.mockResolvedValueOnce(review);
      manager.query.mockResolvedValue([[{ ...book, publisherId: 'pub-1' }], 1]);

      await expect(service.remove(userId, bookId)).resolves.toEqual({ book });
      expect(manager.findOne).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          where: { userId, bookId },
          lock: { mode: 'pessimistic_write' },
        }),
      );
      expect(manager.delete).toHaveBeenCalledWith(expect.anything(), {
        id: review.id,
      });
      expect(manager.query).toHaveBeenCalledWith(expect.any(String), [
        bookId,
        -4,
        -1,
      ]);
      const [entity, where, values] = manager.update.mock.calls[0] as [
        unknown,
        object,
        { ratingCount: () => string; updatedAt: () => string },
      ];
      expect([entity, where]).toEqual([Publisher, { id: 'pub-1' }]);
      expect(values.ratingCount()).toBe('rating_count + -1');
      expect(values.updatedAt()).toBe('updated_at');
    });

    it('throws NOT_FOUND when there is no review to delete', async () => {
      manager.findOne.mockResolvedValueOnce(null);

      await expect(service.remove(userId, bookId)).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.query).not.toHaveBeenCalled();
    });
  });
});
