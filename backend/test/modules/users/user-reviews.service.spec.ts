import { DataSource } from 'typeorm';
import { UserReviewsService } from '../../../src/modules/users/user-reviews.service';
import { UsersService } from '../../../src/modules/users/users.service';
import { AppException } from '../../../src/utils/errors/app.exception';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('UserReviewsService', () => {
  const queryBuilder = { getRawMany: jest.fn() } as Record<string, jest.Mock>;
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
  const usersService = { findReader: jest.fn() };
  const service = new UserReviewsService(
    {
      manager: { createQueryBuilder: jest.fn(() => queryBuilder) },
    } as unknown as DataSource,
    usersService as unknown as UsersService,
  );
  const createdAt = new Date('2026-12-04T01:00:00Z');
  const rowOf = (i: number) => ({
    id: `review-${i}`,
    rating: 4,
    comment: null,
    createdAt,
    updatedAt: createdAt,
    title: `Sách ${i}`,
    slug: `sach-${i}`,
    coverPublicId: null,
    contributors: [
      { name: 'Tác giả A', role: 'author' },
      { name: 'Dịch giả B', role: 'translator' },
    ],
    bookStatus: 'active',
    publisherStatus: 'active',
  });

  beforeEach(() => jest.clearAllMocks());

  it('returns 10 newest reviews, star-only ones included, and the next position', async () => {
    queryBuilder.getRawMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => rowOf(i)),
    );

    const page = await service.list('user-1', {});

    expect(page.reviews).toHaveLength(10);
    expect(page.reviews[0]).toEqual({
      id: 'review-0',
      rating: 4,
      comment: null,
      createdAt,
      updatedAt: createdAt,
      book: {
        title: 'Sách 0',
        slug: 'sach-0',
        coverPublicId: null,
        authors: ['Tác giả A'],
        canOpenBook: true,
      },
    });
    expect(page.next).toEqual({ afterId: 'review-9' });
    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
  });

  it.each([
    ['hidden', 'active'],
    ['active', 'suspended'],
  ])(
    'keeps a review whose book cannot be opened (%s, %s)',
    async (bookStatus, publisherStatus) => {
      queryBuilder.getRawMany.mockResolvedValue([
        { ...rowOf(1), bookStatus, publisherStatus },
      ]);

      const page = await service.list('user-1', { afterId: 'review-9' });

      expect(page.reviews[0].book).toMatchObject({
        title: 'Sách 1',
        canOpenBook: false,
      });
      expect(page.next).toBeUndefined();
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('r.id < :afterId', {
        afterId: 'review-9',
      });
    },
  );

  it('throws 404 without listing when there is no such reader', async () => {
    usersService.findReader.mockRejectedValueOnce(
      new AppException(ERRORS.NOT_FOUND),
    );

    await expect(service.list('user-1', {})).rejects.toMatchObject({
      code: ERRORS.NOT_FOUND.code,
    });
    expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
  });
});
