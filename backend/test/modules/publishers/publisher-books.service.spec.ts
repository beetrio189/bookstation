import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { Book } from '../../../src/modules/books/entities/book.entity';
import { CoverQueueService } from '../../../src/modules/cover/cover-queue.service';
import { PageView } from '../../../src/modules/page-views/entities/page-view.entity';
import { findPublisherId } from '../../../src/modules/publishers/find-publisher-id';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { ListPublisherBooksQuery } from '../../../src/modules/publishers/dto/list-publisher-books.query';
import { PublisherBooksService } from '../../../src/modules/publishers/publisher-books.service';
import { writeSystemLog } from '../../../src/modules/admin/write-system-log';
import { PageViewTargetType } from '../../../src/utils/enums/page-view-target-type.enum';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { ERRORS } from '../../../src/utils/errors/errors';
import type { AuthUser } from '../../../src/utils/types/auth-user';

jest.mock('../../../src/modules/publishers/find-publisher-id');
jest.mock('../../../src/modules/admin/write-system-log');

describe('PublisherBooksService hide / unhide', () => {
  const manager = { findOne: jest.fn(), update: jest.fn() };
  const service = new PublisherBooksService(
    {
      manager,
      transaction: jest.fn((work: (m: typeof manager) => unknown) =>
        work(manager),
      ),
    } as unknown as DataSource,
    {} as Redis,
    {} as CoverQueueService,
  );
  const user = { id: 'editor-user' } as AuthUser;

  beforeEach(() => {
    jest.resetAllMocks();
    (
      service as unknown as { dataSource: { transaction: jest.Mock } }
    ).dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it.each([
    ['hide', 'active', 'hidden', SystemActionType.BOOK_HIDDEN],
    ['unhide', 'hidden', 'active', SystemActionType.BOOK_UNHIDDEN],
  ] as const)(
    '%s locks the own book, changes the status and logs',
    async (method, before, after, actionType) => {
      manager.findOne.mockResolvedValue({ title: 'Sách 1', status: before });

      await expect(service[method](user, 'book-1', '')).resolves.toEqual({});
      expect(manager.findOne).toHaveBeenCalledWith(Book, {
        where: { id: 'book-1', publisherId: 'publisher-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.update).toHaveBeenCalledWith(
        Book,
        { id: 'book-1' },
        { status: after },
      );
      expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
        actionType,
        targetId: 'book-1',
        targetName: 'Sách 1',
        note: '',
      });
    },
  );

  it.each([
    ['hide', 'hidden', ERRORS.BOOK_ALREADY_HIDDEN.code],
    ['unhide', 'active', ERRORS.BOOK_NOT_HIDDEN.code],
  ] as const)(
    '%s throws 409 when the book is already %s',
    async (method, status, code) => {
      manager.findOne.mockResolvedValue({ title: 'Sách 1', status });

      await expect(service[method](user, 'book-1', '')).rejects.toMatchObject({
        code,
      });
      expect(manager.update).not.toHaveBeenCalled();
      expect(writeSystemLog).not.toHaveBeenCalled();
    },
  );

  it.each(['hide', 'unhide'] as const)(
    "%s throws 404 for another publisher's book",
    async (method) => {
      manager.findOne.mockResolvedValue(null);

      await expect(service[method](user, 'book-1', '')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(manager.update).not.toHaveBeenCalled();
    },
  );
});

describe('PublisherBooksService remove', () => {
  const manager = {
    findOne: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
  };
  const coverQueueService = { enqueueDestroy: jest.fn() };
  const service = new PublisherBooksService(
    {
      manager,
      transaction: (work: (m: typeof manager) => unknown) => work(manager),
    } as unknown as DataSource,
    {} as Redis,
    coverQueueService as unknown as CoverQueueService,
  );
  const user = { id: 'editor-user' } as AuthUser;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it('deletes the book and takes its reviews off the publisher count', async () => {
    manager.findOne.mockResolvedValue({
      title: 'Sách 1',
      ratingCount: 7,
      coverPublicId: 'cover-1',
    });

    await expect(service.remove(user, 'book-1', '')).resolves.toEqual({});
    expect(manager.delete).toHaveBeenCalledWith(Book, { id: 'book-1' });
    expect(manager.delete).toHaveBeenCalledWith(PageView, {
      targetType: PageViewTargetType.BOOKS,
      targetId: 'book-1',
    });
    const [entity, where, values] = manager.update.mock.calls[0] as [
      unknown,
      object,
      { ratingCount: () => string; updatedAt: () => string },
    ];
    expect([entity, where]).toEqual([Publisher, { id: 'publisher-1' }]);
    expect(values.ratingCount()).toBe('rating_count - 7');
    expect(values.updatedAt()).toBe('updated_at');
    expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith('cover-1');
  });

  it('leaves the publisher count alone when the book has no reviews', async () => {
    manager.findOne.mockResolvedValue({
      title: 'Sách 1',
      ratingCount: 0,
      coverPublicId: null,
    });

    await service.remove(user, 'book-1', '');

    expect(manager.update).not.toHaveBeenCalled();
  });
});

describe('PublisherBooksService list', () => {
  const queryBuilder = {
    select: jest.fn(),
    addSelect: jest.fn(),
    where: jest.fn(),
    andWhere: jest.fn(),
    orderBy: jest.fn(),
    addOrderBy: jest.fn(),
    offset: jest.fn(),
    limit: jest.fn(),
    clone: jest.fn(),
    getCount: jest.fn(),
    getRawMany: jest.fn(),
  };
  const manager = { createQueryBuilder: jest.fn(() => queryBuilder) };
  const service = new PublisherBooksService(
    { manager } as unknown as DataSource,
    {} as Redis,
    {} as CoverQueueService,
  );
  const params = {
    page: 1,
    limit: 20,
    q: '',
    genres: [],
  } as unknown as ListPublisherBooksQuery;

  beforeEach(() => {
    jest.resetAllMocks();
    manager.createQueryBuilder.mockReturnValue(queryBuilder);
    for (const key of [
      'select',
      'addSelect',
      'where',
      'andWhere',
      'orderBy',
      'addOrderBy',
      'offset',
      'limit',
      'clone',
    ] as const) {
      queryBuilder[key].mockReturnValue(queryBuilder);
    }
    queryBuilder.getCount.mockResolvedValue(0);
    queryBuilder.getRawMany.mockResolvedValue([]);
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it('finds the publisher of an editor', async () => {
    await service.list(
      { id: 'editor-user', role: RoleCode.EDITOR } as AuthUser,
      params,
    );

    expect(findPublisherId).toHaveBeenCalledWith(manager, 'editor-user', false);
  });

  it('lets the publisher owner list their own books', async () => {
    await expect(
      service.list(
        { id: 'owner-user', role: RoleCode.PUBLISHER } as AuthUser,
        params,
      ),
    ).resolves.toEqual({
      items: [],
      page: 1,
      limit: 20,
      total: 0,
      totalPages: 0,
    });

    expect(findPublisherId).toHaveBeenCalledWith(manager, 'owner-user', true);
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'book.publisher_id = :publisherId',
      { publisherId: 'publisher-1' },
    );
  });
});
