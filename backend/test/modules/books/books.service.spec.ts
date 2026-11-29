import { DataSource } from 'typeorm';
import { BooksService } from '../../../src/modules/books/books.service';
import { ContributorRole } from '../../../src/modules/books/entities/book.entity';

describe('BooksService', () => {
  const queryBuilder = { getRawMany: jest.fn() } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'limit',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const service = new BooksService({
    manager: { createQueryBuilder: jest.fn(() => queryBuilder) },
  } as unknown as DataSource);

  const bookOf = (i: number) => ({
    id: `0000000${i}-0000-7000-8000-000000000000`,
    slug: `sach-${i}`,
    title: `Sách ${i}`,
    description: `Mô tả ${i}`,
    coverPublicId: null,
    contributors: [
      { name: `Tác giả ${i}`, role: ContributorRole.AUTHOR },
      { name: 'Người dịch', role: ContributorRole.TRANSLATOR },
    ],
    publisherName: 'Kim Đồng',
    ratingAvg: null,
    ratingCount: 0,
    publishingDecisionDate: `2026-11-${String(20 - i).padStart(2, '0')}`,
  });

  beforeEach(() => jest.clearAllMocks());

  it('returns 10 cards and the position of the 10th when there are more', async () => {
    queryBuilder.getRawMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => bookOf(i)),
    );

    const page = await service.newest({});

    expect(page.items).toHaveLength(10);
    expect(page.items[0]).toEqual({
      id: '00000000-0000-7000-8000-000000000000',
      slug: 'sach-0',
      title: 'Sách 0',
      description: 'Mô tả 0',
      coverPublicId: null,
      authors: ['Tác giả 0'],
      publisherName: 'Kim Đồng',
      ratingAvg: null,
      ratingCount: 0,
    });
    expect(queryBuilder.addSelect).toHaveBeenCalledWith(
      'left(b.description, 300)',
      'description',
    );
    expect(page.next).toEqual({
      afterDate: '2026-11-11',
      afterId: '00000009-0000-7000-8000-000000000000',
    });
    expect(queryBuilder.limit).toHaveBeenCalledWith(11);
    expect(queryBuilder.andWhere).not.toHaveBeenCalled();
  });

  it('reads after the given position and omits next on the last page', async () => {
    queryBuilder.getRawMany.mockResolvedValue([bookOf(1)]);

    const page = await service.newest({
      afterDate: '2026-11-11',
      afterId: '00000009-0000-7000-8000-000000000000',
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      '(b.publishing_decision_date, b.id) < (:afterDate, :afterId)',
      {
        afterDate: '2026-11-11',
        afterId: '00000009-0000-7000-8000-000000000000',
      },
    );
    expect(page).toEqual({
      items: [expect.objectContaining({ id: bookOf(1).id })],
    });
  });
});
