import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { Book } from '../../../src/modules/books/entities/book.entity';
import { CoverQueueService } from '../../../src/modules/cover/cover-queue.service';
import { findPublisherId } from '../../../src/modules/publishers/find-publisher-id';
import { PublisherBooksService } from '../../../src/modules/publishers/publisher-books.service';
import { writeSystemLog } from '../../../src/modules/admin/write-system-log';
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
