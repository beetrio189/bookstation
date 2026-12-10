import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { BookReviewSort } from '../../../src/modules/books/dto/book-reviews.query';
import { findPublisherId } from '../../../src/modules/publishers/find-publisher-id';
import { PublisherStatsService } from '../../../src/modules/publishers/publisher-stats.service';
import { BookStatus } from '../../../src/utils/enums/book-status.enum';
import { PageViewTargetType } from '../../../src/utils/enums/page-view-target-type.enum';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { ERRORS } from '../../../src/utils/errors/errors';
import type { AuthUser } from '../../../src/utils/types/auth-user';

jest.mock('../../../src/modules/publishers/find-publisher-id');

describe('PublisherStatsService', () => {
  const queryBuilder = {
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'innerJoin',
    'select',
    'addSelect',
    'where',
    'andWhere',
    'setParameters',
    'groupBy',
    'orderBy',
    'addOrderBy',
    'limit',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    existsBy: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const dataSource = { manager, query: jest.fn() };
  const service = new PublisherStatsService(
    dataSource as unknown as DataSource,
  );
  const owner: AuthUser = { id: 'owner-user', role: RoleCode.PUBLISHER };
  const range = { from: '2026-12-01', to: '2026-12-10' };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
    dataSource.query.mockResolvedValue([]);
  });

  describe('overview', () => {
    it('reads live counts from books and the distribution from the view', async () => {
      queryBuilder.getRawOne
        .mockResolvedValueOnce({ createdOn: '2026-11-30' })
        .mockResolvedValueOnce({
          active: 120,
          hidden: 3,
          ratingCount: 1290,
          ratingAvg: 3.92,
        });
      dataSource.query.mockResolvedValue([
        { r1: 89, r2: 116, r3: 193, r4: 347, r5: 539 },
      ]);

      await expect(service.overview(owner)).resolves.toEqual({
        createdOn: '2026-11-30',
        books: { active: 120, hidden: 3 },
        reviews: {
          count: 1290,
          average: 3.92,
          distribution: { '1': 89, '2': 116, '3': 193, '4': 347, '5': 539 },
        },
      });
      expect(findPublisherId).toHaveBeenCalledWith(manager, 'owner-user', true);
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'b.publisher_id = :publisherId',
        { publisherId: 'publisher-1' },
      );
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining('FROM book_rating_stats s'),
        ['publisher-1'],
      );
    });
  });

  describe('timeline', () => {
    it('counts publisher page views per bucket', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-11-30' });
      dataSource.query.mockResolvedValue([
        { start: '2026-12-01', end: '2026-12-01', views: 11 },
      ]);

      await expect(service.timeline(owner, range)).resolves.toEqual({
        unit: 'day',
        buckets: [{ start: '2026-12-01', end: '2026-12-01', views: 11 }],
      });
      expect(dataSource.query).toHaveBeenCalledWith(
        expect.stringContaining("pv.target_type = 'publishers'"),
        ['2026-12-01', '2026-12-10', 'day', '1 day', 'publisher-1'],
      );
    });

    it('rejects a range starting before the publisher was created', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-12-02' });

      await expect(service.timeline(owner, range)).rejects.toMatchObject({
        code: ERRORS.VALIDATION_ERROR.code,
      });
      expect(dataSource.query).not.toHaveBeenCalled();
    });
  });

  describe('topBooks', () => {
    it('sums book views of the publisher in the range, top 10', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-11-30' });
      queryBuilder.getRawMany.mockResolvedValue([
        { id: 'book-1', title: 'A', status: BookStatus.HIDDEN, views: 9 },
      ]);

      await expect(service.topBooks(owner, range)).resolves.toEqual({
        books: [
          { id: 'book-1', title: 'A', status: BookStatus.HIDDEN, views: 9 },
        ],
      });
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'pv.target_type = :type',
        { type: PageViewTargetType.BOOKS },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'pv.date BETWEEN :from AND :to',
        range,
      );
      expect(queryBuilder.limit).toHaveBeenCalledWith(10);
    });

    it('rejects a range starting before the publisher was created', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-12-05' });

      await expect(service.topBooks(owner, range)).rejects.toMatchObject({
        code: ERRORS.VALIDATION_ERROR.code,
      });
    });
  });

  describe('book', () => {
    it('returns 404 for a book of another publisher', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.book(owner, 'book-x')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'b.publisher_id = :publisherId',
        { publisherId: 'publisher-1' },
      );
    });

    it('uses zeros when the view has no row for the book yet', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ id: 'book-1', title: 'A' });

      await expect(service.book(owner, 'book-1')).resolves.toMatchObject({
        id: 'book-1',
        distribution: { '1': 0, '2': 0, '3': 0, '4': 0, '5': 0 },
      });
    });
  });

  describe('bookTimeline', () => {
    it('returns views and new reviews of the book per bucket', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-11-30' });

      await service.bookTimeline(owner, 'book-1', range);

      const [sql, params] = dataSource.query.mock.calls[0] as [
        string,
        unknown[],
      ];
      expect(sql).toContain("pv.target_type = 'books'");
      expect(sql).toContain('FROM book_reviews r');
      expect(params).toEqual([
        '2026-12-01',
        '2026-12-10',
        'day',
        '1 day',
        'book-1',
      ]);
    });

    it('rejects a range starting before the book was created', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ createdOn: '2026-12-03' });

      await expect(
        service.bookTimeline(owner, 'book-1', range),
      ).rejects.toMatchObject({ code: ERRORS.VALIDATION_ERROR.code });
    });

    it('returns 404 for a book of another publisher', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(
        service.bookTimeline(owner, 'book-x', range),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    });
  });

  describe('bookReviews', () => {
    const row = (id: string) => ({
      id,
      rating: 5,
      comment: 'Hay',
      createdAt: new Date(0),
      updatedAt: new Date(0),
      userId: 'user-1',
      userName: 'Độc giả',
      userAvatarPublicId: null,
    });

    it('returns 404 for a book of another publisher', async () => {
      manager.existsBy.mockResolvedValue(false);

      await expect(
        service.bookReviews(owner, 'book-x', {}),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
      expect(manager.existsBy).toHaveBeenCalledWith(expect.anything(), {
        id: 'book-x',
        publisherId: 'publisher-1',
      });
    });

    it('pages commented reviews by id and does not check the book status', async () => {
      manager.existsBy.mockResolvedValue(true);
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 11 }, (_, i) => row(`review-${i}`)),
      );

      const page = await service.bookReviews(owner, 'book-1', {
        sort: BookReviewSort.OLDEST,
        rating: 5,
        afterId: 'review-x',
      });

      expect(page.reviews).toHaveLength(10);
      expect(page.reviews[0].user).toEqual({
        id: 'user-1',
        name: 'Độc giả',
        avatarPublicId: null,
      });
      expect(page.next).toEqual({ afterId: 'review-9' });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'r.comment IS NOT NULL',
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.rating = :rating', {
        rating: 5,
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.id > :afterId', {
        afterId: 'review-x',
      });
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('r.id', 'ASC');
    });
  });
});
