import { DataSource } from 'typeorm';
import { SearchService } from '../../../src/modules/search/search.service';

const bookRow = (i: number, extra: object = {}) => ({
  id: `book-${i}`,
  slug: `sach-${i}`,
  title: `Sách ${i}`,
  description: null,
  coverPublicId: null,
  contributors: [
    { name: 'Tác giả', role: 'author' },
    { name: 'Dịch giả', role: 'translator' },
  ],
  publisherName: 'Nhã Nam',
  ratingAvg: 4,
  ratingCount: 30 - i,
  ratingScore: 3.9,
  searchText: `sach ${i}`,
  score: null,
  ...extra,
});

describe('SearchService', () => {
  const query = jest.fn();
  const service = new SearchService({ query } as unknown as DataSource);

  beforeEach(() => {
    query.mockReset();
  });

  describe('suggest', () => {
    it('uses the prefix index for 1–2 characters with an escaped pattern', async () => {
      query
        .mockResolvedValueOnce([bookRow(1)])
        .mockResolvedValueOnce([
          { id: 'pub-1', slug: 'nha-nam', name: 'Nhã Nam', logoPublicId: null },
        ]);

      const result = await service.suggest({ q: '%a' });

      const [bookSql, bookParams] = query.mock.calls[0] as [string, unknown[]];
      expect(bookSql).toContain('b.search_text LIKE f_unaccent(lower($1))');
      expect(bookSql).toContain('ORDER BY b.search_text USING ~<~, b.id');
      expect(bookSql).toContain('LIMIT 5');
      expect(bookParams).toEqual(['\\%a%', 'active', 'active']);
      const [pubSql] = query.mock.calls[1] as [string];
      expect(pubSql).toContain('LIMIT 3');
      expect(result).toEqual({
        books: [
          expect.objectContaining({ id: 'book-1', authors: ['Tác giả'] }),
        ],
        publishers: [
          { id: 'pub-1', slug: 'nha-nam', name: 'Nhã Nam', logoPublicId: null },
        ],
      });
    });

    it('uses trigram word similarity from 3 characters', async () => {
      query.mockResolvedValue([]);

      await service.suggest({ q: 'kim' });

      const [bookSql, bookParams] = query.mock.calls[0] as [string, unknown[]];
      expect(bookSql).toContain('f_unaccent(lower($1)) <% b.search_text');
      expect(bookSql).toContain(
        'word_similarity(f_unaccent(lower($1)), b.search_text) DESC, b.rating_count DESC',
      );
      expect(bookParams[0]).toBe('kim');
    });
  });

  describe('books', () => {
    it('returns 10 books and a prefix position for short keywords', async () => {
      query.mockResolvedValue(Array.from({ length: 11 }, (_, i) => bookRow(i)));

      const page = await service.books({
        q: 'sa',
        afterText: 'sa',
        afterId: 'book-0',
      });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('b.search_text ~>=~ $4::text');
      expect(sql).toContain('LIMIT 11');
      expect(params).toEqual(['sa%', 'active', 'active', 'sa', 'book-0']);
      expect(page.items).toHaveLength(10);
      expect(page.next).toEqual({ afterText: 'sach 9', afterId: 'book-9' });
    });

    it('returns a score position compared as real for trigram keywords', async () => {
      query.mockResolvedValue(
        Array.from({ length: 11 }, (_, i) =>
          bookRow(i, { score: '0.6666667' }),
        ),
      );

      const page = await service.books({ q: 'sach' });

      const [sql, params] = query.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain('< (CAST($4 AS real), $5::int, $6::uuid)');
      expect(params).toEqual(['sach', 'active', 'active', null, null, null]);
      expect(page.next).toEqual({
        afterScore: '0.6666667',
        afterCount: 21,
        afterId: 'book-9',
      });
    });

    it('has no next position on the last page', async () => {
      query.mockResolvedValue([bookRow(1)]);

      await expect(service.books({ q: 'sach' })).resolves.toEqual({
        items: [expect.objectContaining({ id: 'book-1' })],
      });
    });
  });

  describe('publishers', () => {
    it('returns 20 publishers with book counts and a position', async () => {
      query.mockResolvedValue(
        Array.from({ length: 21 }, (_, i) => ({
          id: `pub-${i}`,
          slug: `nxb-${i}`,
          name: `NXB ${i}`,
          logoPublicId: null,
          bookCount: 2,
          ratingCount: 5,
          searchText: `nxb ${i}`,
          score: '0.75',
        })),
      );

      const page = await service.publishers({ q: 'nxb' });

      const [sql] = query.mock.calls[0] as [string];
      expect(sql).toContain('LIMIT 21');
      expect(sql).toContain('AS "bookCount"');
      expect(page.items).toHaveLength(20);
      expect(page.items[0]).toEqual({
        id: 'pub-0',
        slug: 'nxb-0',
        name: 'NXB 0',
        logoPublicId: null,
        bookCount: 2,
        ratingCount: 5,
      });
      expect(page.next).toEqual({
        afterScore: '0.75',
        afterCount: 5,
        afterId: 'pub-19',
      });
    });
  });
});
