import { DataSource } from 'typeorm';
import { BooksService } from '../../../src/modules/books/books.service';
import { ContributorRole } from '../../../src/modules/books/entities/book.entity';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('BooksService', () => {
  const queryBuilder = {
    getRawMany: jest.fn(),
    getRawOne: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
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
    ratingAvg: 0,
    ratingCount: 0,
    ratingScore: 0,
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
      ratingAvg: 0,
      ratingCount: 0,
      ratingScore: 0,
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
    // Bỏ sách bị ẩn và sách của NXB bị đình chỉ; trang đầu không có điều kiện vị trí
    expect(queryBuilder.where).toHaveBeenCalledWith('b.status = :bookStatus', {
      bookStatus: 'active',
    });
    expect(queryBuilder.andWhere.mock.calls).toEqual([
      ['p.status = :publisherStatus', { publisherStatus: 'active' }],
    ]);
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

  describe('topRated', () => {
    const ratedOf = (i: number) => ({
      ...bookOf(i),
      ratingAvg: 4.5,
      ratingCount: 50 - i,
      ratingScore: 4.36,
    });

    it('orders by score, then count, then id and returns score + the 10th position', async () => {
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 11 }, (_, i) => ratedOf(i)),
      );

      const page = await service.topRated({});

      expect(page.items).toHaveLength(10);
      expect(page.items[0]).toEqual({
        id: '00000000-0000-7000-8000-000000000000',
        slug: 'sach-0',
        title: 'Sách 0',
        description: 'Mô tả 0',
        coverPublicId: null,
        authors: ['Tác giả 0'],
        publisherName: 'Kim Đồng',
        ratingAvg: 4.5,
        ratingCount: 50,
        ratingScore: 4.36,
      });
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'b.rating_score',
        'DESC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'b.rating_count',
        'DESC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('b.id', 'DESC');
      expect(page.next).toEqual({
        afterScore: '4.36',
        afterCount: 41,
        afterId: '00000009-0000-7000-8000-000000000000',
      });
      // Bỏ sách bị ẩn và sách của NXB bị đình chỉ; trang đầu không có điều kiện vị trí
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'b.status = :bookStatus',
        {
          bookStatus: 'active',
        },
      );
      expect(queryBuilder.andWhere.mock.calls).toEqual([
        ['p.status = :publisherStatus', { publisherStatus: 'active' }],
      ]);
    });

    it('keeps two decimals in the next position for a whole score (3 → "3.00")', async () => {
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 11 }, (_, i) => ({
          ...ratedOf(i),
          ratingScore: 3,
        })),
      );

      const page = await service.topRated({});

      expect(page.next?.afterScore).toBe('3.00');
    });

    it('reads after the given position and omits next on the last page', async () => {
      queryBuilder.getRawMany.mockResolvedValue([ratedOf(1)]);

      const page = await service.topRated({
        afterScore: '4.36',
        afterCount: 41,
        afterId: '00000009-0000-7000-8000-000000000000',
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(b.rating_score, b.rating_count, b.id) < (:afterScore, :afterCount, :afterId)',
        {
          afterScore: '4.36',
          afterCount: 41,
          afterId: '00000009-0000-7000-8000-000000000000',
        },
      );
      expect(page).toEqual({
        items: [expect.objectContaining({ id: ratedOf(1).id })],
      });
    });
  });

  describe('findBySlug', () => {
    const row = {
      id: '00000000-0000-7000-8000-000000000000',
      slug: 'rung-na-uy',
      title: 'Rừng Na Uy',
      description: 'Tokyo cuối thập niên 1960',
      coverPublicId: 'bookstation/covers/abc',
      contributors: [
        { name: 'Haruki Murakami', role: ContributorRole.AUTHOR },
        { name: 'Trịnh Lữ', role: ContributorRole.TRANSLATOR },
      ],
      publishingDecisionDate: '2018-05-14',
      ratingAvg: 4.9,
      ratingCount: 312,
      ratingScore: 4.85,
      status: 'active',
      publisherStatus: 'active',
      publisherName: 'Nhã Nam',
      publisherSlug: 'nha-nam',
      publisherLogoPublicId: null,
    };
    const genres = [{ name: 'Văn học nước ngoài', slug: 'van-hoc-nuoc-ngoai' }];

    it('returns the book with full contributors, publisher and genres', async () => {
      queryBuilder.getRawOne.mockResolvedValue(row);
      queryBuilder.getRawMany.mockResolvedValue(genres);

      await expect(service.findBySlug('rung-na-uy')).resolves.toEqual({
        id: row.id,
        slug: 'rung-na-uy',
        title: 'Rừng Na Uy',
        description: 'Tokyo cuối thập niên 1960',
        coverPublicId: 'bookstation/covers/abc',
        contributors: row.contributors,
        publishingDecisionDate: '2018-05-14',
        ratingAvg: 4.9,
        ratingCount: 312,
        ratingScore: 4.85,
        publisher: { name: 'Nhã Nam', slug: 'nha-nam', logoPublicId: null },
        genres,
      });
      expect(queryBuilder.where).toHaveBeenCalledWith('b.slug = :slug', {
        slug: 'rung-na-uy',
      });
      // Query thứ hai: thể loại của đúng cuốn này, xếp theo tên
      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        'book_genres',
        'bg',
        'bg.genre_id = g.id',
      );
      expect(queryBuilder.where).toHaveBeenCalledWith('bg.book_id = :bookId', {
        bookId: row.id,
      });
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('g.name');
    });

    it('returns [] when the book has no genre', async () => {
      queryBuilder.getRawOne.mockResolvedValue(row);
      queryBuilder.getRawMany.mockResolvedValue([]);

      await expect(service.findBySlug('rung-na-uy')).resolves.toMatchObject({
        genres: [],
      });
    });

    it('does not hide books of locked publishers (no users join)', async () => {
      queryBuilder.getRawOne.mockResolvedValue(row);
      queryBuilder.getRawMany.mockResolvedValue(genres);

      await service.findBySlug('rung-na-uy');

      // Query sách chỉ JOIN publishers; lần JOIN còn lại là book_genres của query thể loại
      expect(queryBuilder.innerJoin).toHaveBeenCalledTimes(2);
      expect(queryBuilder.innerJoin).toHaveBeenNthCalledWith(
        1,
        expect.anything(),
        'p',
        'p.id = b.publisher_id',
      );
    });

    it.each([
      ['the book is hidden', { status: 'hidden' }],
      ['the publisher is suspended', { publisherStatus: 'suspended' }],
    ])('throws BOOK_HIDDEN when %s', async (_, override) => {
      queryBuilder.getRawOne.mockResolvedValue({ ...row, ...override });

      await expect(service.findBySlug('rung-na-uy')).rejects.toMatchObject({
        code: ERRORS.BOOK_HIDDEN.code,
      });
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
    });

    it('throws 404 when no book has the slug', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.findBySlug('khong-co')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
    });

    it.each([
      ['uppercase', 'Rung-Na-Uy'],
      ['accents', 'rừng-na-uy'],
      ['double dash', 'rung--na-uy'],
      ['leading dash', '-rung'],
      ['path characters', '..%2F..'],
      ['too long', 'a'.repeat(256)],
    ])(
      'throws 404 without querying for a malformed slug (%s)',
      async (_, slug) => {
        await expect(service.findBySlug(slug)).rejects.toMatchObject({
          code: ERRORS.NOT_FOUND.code,
        });
        expect(queryBuilder.getRawOne).not.toHaveBeenCalled();
      },
    );
  });
});
