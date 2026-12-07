import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { PublishersService } from '../../../src/modules/publishers/publishers.service';
import { PublisherBooksSort } from '../../../src/modules/publishers/dto/publisher-books-page.query';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('PublishersService', () => {
  const queryBuilder = {
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
  };
  const manager = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    findOne: jest.fn(),
  };
  const service = new PublishersService({ manager } as unknown as DataSource);

  const itemOf = (i: number) => ({
    id: `0000000${i}-0000-4000-8000-000000000000`,
    slug: `nxb-${i}`,
    name: `NXB ${i}`,
    logoPublicId: null,
    bookCount: 3,
    ratingCount: 100 - i,
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('findBySlug', () => {
    it('returns the active publisher with its counts', async () => {
      const publisher = { id: 'pub-1', slug: 'nha-nam', bookCount: 5 };
      queryBuilder.getRawOne.mockResolvedValue(publisher);

      await expect(service.findBySlug('nha-nam')).resolves.toBe(publisher);
      expect(queryBuilder.where).toHaveBeenCalledWith('p.slug = :slug', {
        slug: 'nha-nam',
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'p.status = :publisherStatus',
        { publisherStatus: 'active' },
      );
    });

    it('throws 404 for a malformed slug without touching the database', async () => {
      await expect(service.findBySlug('Nha Nam')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(manager.createQueryBuilder).not.toHaveBeenCalled();
    });

    it('throws 404 when missing or suspended', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.findBySlug('nha-nam')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
    });
  });

  describe('list', () => {
    it('returns 20 publishers and the position of the 20th when there are more', async () => {
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 21 }, (_, i) => itemOf(i)),
      );

      const page = await service.list({});

      expect(page.items).toHaveLength(20);
      expect(page.next).toEqual({ afterCount: 81, afterId: itemOf(19).id });
      expect(queryBuilder.limit).toHaveBeenCalledWith(21);
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'p.rating_count',
        'DESC',
      );
    });

    it('continues after the given position and has no next on the last page', async () => {
      queryBuilder.getRawMany.mockResolvedValue([itemOf(1)]);

      const page = await service.list({ afterCount: 5, afterId: 'id-5' });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(p.rating_count, p.id) < (:afterCount, :afterId)',
        { afterCount: 5, afterId: 'id-5' },
      );
      expect(page).toEqual({ items: [itemOf(1)] });
    });
  });

  describe('books', () => {
    const bookOf = (i: number) => ({
      id: `0000000${i}-0000-4000-8000-00000000b00c`,
      slug: `sach-${i}`,
      title: `Sách ${i}`,
      description: null,
      coverPublicId: null,
      contributors: [
        { name: 'Tác giả', role: 'author' },
        { name: 'Dịch giả', role: 'translator' },
      ],
      publisherName: 'Nhã Nam',
      ratingAvg: 4.5,
      ratingCount: 10 - i,
      ratingScore: 4.25,
      publishingDecisionDate: `2026-01-0${i}`,
    });

    beforeEach(() => {
      manager.findOne.mockResolvedValue({ id: 'pub-1' });
    });

    it('lists 12 newest books of the active publisher and returns a date position', async () => {
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 13 }, (_, i) => bookOf(i % 10)),
      );

      const page = await service.books('nha-nam', {
        sort: PublisherBooksSort.NEWEST,
      });

      expect(manager.findOne).toHaveBeenCalledWith(expect.anything(), {
        select: { id: true },
        where: { slug: 'nha-nam', status: 'active' },
      });
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'b.publisher_id = :publisherId',
        { publisherId: 'pub-1' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'b.publishing_decision_date',
        'DESC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('b.id', 'DESC');
      expect(page.items).toHaveLength(12);
      expect(page.items[0].authors).toEqual(['Tác giả']);
      expect(page.next).toEqual({
        afterDate: '2026-01-01',
        afterId: bookOf(1).id,
      });
    });

    it('sorts oldest ascending and continues after the position', async () => {
      queryBuilder.getRawMany.mockResolvedValue([bookOf(1)]);

      const page = await service.books('nha-nam', {
        sort: PublisherBooksSort.OLDEST,
        afterDate: '2026-01-01',
        afterId: 'id-1',
      });

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'b.publishing_decision_date',
        'ASC',
      );
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('b.id', 'ASC');
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(b.publishing_decision_date, b.id) > (:afterDate, :afterId)',
        { afterDate: '2026-01-01', afterId: 'id-1' },
      );
      expect(page.next).toBeUndefined();
    });

    it('sorts top-rated by score, count, id and returns a score position', async () => {
      queryBuilder.getRawMany.mockResolvedValue(
        Array.from({ length: 13 }, (_, i) => bookOf(i % 10)),
      );

      const page = await service.books('nha-nam', {
        sort: PublisherBooksSort.TOP_RATED,
        afterScore: '4.50',
        afterCount: 3,
        afterId: 'id-1',
      });

      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'b.rating_score',
        'DESC',
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        '(b.rating_score, b.rating_count, b.id) < (:afterScore, :afterCount, :afterId)',
        { afterScore: '4.50', afterCount: 3, afterId: 'id-1' },
      );
      expect(page.next).toEqual({
        afterScore: '4.25',
        afterCount: 9,
        afterId: bookOf(1).id,
      });
    });

    it('throws 404 for a malformed slug or a missing/suspended publisher', async () => {
      await expect(
        service.books('Nha Nam', { sort: PublisherBooksSort.NEWEST }),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
      expect(manager.findOne).not.toHaveBeenCalled();

      manager.findOne.mockResolvedValue(null);
      await expect(
        service.books('nha-nam', { sort: PublisherBooksSort.NEWEST }),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
    });
  });
});
