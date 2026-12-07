import { Logger } from '@nestjs/common';
import { In, Repository } from 'typeorm';
import { AdminReadersService } from '../../../src/modules/admin/admin-readers.service';
import { RefreshToken } from '../../../src/modules/auth/entities/refresh-token.entity';
import { BookReview } from '../../../src/modules/books/entities/book-review.entity';
import { Book } from '../../../src/modules/books/entities/book.entity';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { User } from '../../../src/modules/users/entities/user.entity';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { UserStatus } from '../../../src/utils/enums/user-status.enum';

const ACTOR_ID = 'admin-1';
const READER = {
  id: 'reader-1',
  name: 'Độc giả A',
  notificationEmail: 'a@example.com',
  notificationEmailVerified: true,
  status: UserStatus.ACTIVE,
};
const READER_SELECT = {
  select: {
    id: true,
    name: true,
    notificationEmail: true,
    notificationEmailVerified: true,
    status: true,
  },
  where: { id: 'reader-1', role: RoleCode.READER },
  lock: { mode: 'pessimistic_write' },
};

describe('AdminReadersService', () => {
  // Query builder giả: mọi hàm nối chuỗi trả lại chính nó
  const queryBuilder = {
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
    getCount: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'offset',
    'limit',
    'clone',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    find: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    insert: jest.fn(),
    query: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
    transaction: jest.fn(),
  };
  manager.transaction.mockImplementation(
    (work: (m: typeof manager) => unknown) => work(manager),
  );
  const mailQueueService = {
    enqueueReaderLockedEmail: jest.fn(),
    enqueueReaderUnlockedEmail: jest.fn(),
    enqueueReaderDeletedEmail: jest.fn(),
  };
  const service = new AdminReadersService(
    { manager } as unknown as Repository<User>,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOneOrFail.mockResolvedValue({ name: 'Quản trị viên' });
    queryBuilder.getCount.mockResolvedValue(0);
    queryBuilder.getRawMany.mockResolvedValue([]);
  });

  describe('list', () => {
    it('lists only readers, newest first, with page info', async () => {
      queryBuilder.getCount.mockResolvedValueOnce(45);

      await expect(
        service.list({ q: '', page: 2, limit: 20 }),
      ).resolves.toEqual({
        items: [],
        page: 2,
        limit: 20,
        total: 45,
        totalPages: 3,
      });
      expect(queryBuilder.where).toHaveBeenCalledWith('user.role = :role', {
        role: RoleCode.READER,
      });
      expect(queryBuilder.andWhere).not.toHaveBeenCalled();
      expect(queryBuilder.orderBy).not.toHaveBeenCalled();
      expect(queryBuilder.addOrderBy).toHaveBeenCalledWith(
        'user.created_at',
        'DESC',
      );
      expect(queryBuilder.offset).toHaveBeenCalledWith(20);
    });

    it('matches the start of the name for 1–2 characters, escaping LIKE', async () => {
      await service.list({
        q: '%a',
        page: 1,
        limit: 20,
        status: UserStatus.LOCKED,
      });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'user.status = :status',
        { status: UserStatus.LOCKED },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'user.search_text LIKE f_unaccent(lower(:prefix))',
        { prefix: '\\%a%' },
      );
      expect(queryBuilder.orderBy).not.toHaveBeenCalled();
    });

    it('uses trigram from 3 characters, best match first', async () => {
      await service.list({ q: 'Ngyen', page: 1, limit: 20 });

      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'f_unaccent(lower(:q)) <% user.search_text',
        { q: 'Ngyen' },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith(
        'word_similarity(f_unaccent(lower(:q)), user.search_text)',
        'DESC',
      );
    });
  });

  describe('findOne', () => {
    it('returns 404 when the id is not a reader', async () => {
      queryBuilder.getRawOne.mockResolvedValueOnce(undefined);

      await expect(service.findOne('editor-1')).rejects.toMatchObject({
        code: 1003,
      });
      expect(queryBuilder.andWhere).toHaveBeenCalledWith('user.role = :role', {
        role: RoleCode.READER,
      });
    });
  });

  describe('lock', () => {
    it('locks, signs out every device, logs, then queues the email', async () => {
      manager.findOne.mockResolvedValueOnce(READER);

      await expect(service.lock(ACTOR_ID, 'reader-1', 'Spam')).resolves.toEqual(
        {},
      );

      expect(manager.findOne).toHaveBeenCalledWith(User, READER_SELECT);
      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'reader-1' },
        { status: UserStatus.LOCKED },
      );
      expect(manager.delete).toHaveBeenCalledWith(RefreshToken, {
        userId: 'reader-1',
      });
      expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
        actorId: ACTOR_ID,
        actorName: 'Quản trị viên',
        actionType: SystemActionType.READER_LOCK,
        targetId: 'reader-1',
        targetName: 'Độc giả A',
        note: 'Spam',
      });
      expect(mailQueueService.enqueueReaderLockedEmail).toHaveBeenCalledWith(
        'reader-1',
        'a@example.com',
        'Spam',
      );
    });

    it('rejects a reader already locked', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...READER,
        status: UserStatus.LOCKED,
      });

      await expect(
        service.lock(ACTOR_ID, 'reader-1', 'Spam'),
      ).rejects.toMatchObject({ code: 3016 });
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('does not email an unverified address', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...READER,
        notificationEmailVerified: false,
      });

      await service.lock(ACTOR_ID, 'reader-1', 'Tài khoản rác');

      expect(manager.update).toHaveBeenCalled();
      expect(mailQueueService.enqueueReaderLockedEmail).not.toHaveBeenCalled();
    });

    it('still succeeds when the email job cannot be queued', async () => {
      jest.spyOn(Logger.prototype, 'error').mockImplementation();
      manager.findOne.mockResolvedValueOnce(READER);
      mailQueueService.enqueueReaderLockedEmail.mockRejectedValueOnce(
        new Error('Redis down'),
      );

      await expect(service.lock(ACTOR_ID, 'reader-1', 'Spam')).resolves.toEqual(
        {},
      );
    });

    it('returns 404 when there is no such reader', async () => {
      manager.findOne.mockResolvedValueOnce(null);

      await expect(
        service.lock(ACTOR_ID, 'reader-1', 'Spam'),
      ).rejects.toMatchObject({ code: 1003 });
      expect(manager.insert).not.toHaveBeenCalled();
    });
  });

  describe('unlock', () => {
    it('unlocks a locked reader and logs it', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...READER,
        status: UserStatus.LOCKED,
      });

      await expect(
        service.unlock(ACTOR_ID, 'reader-1', 'Đã xác minh'),
      ).resolves.toEqual({});

      expect(manager.update).toHaveBeenCalledWith(
        User,
        { id: 'reader-1' },
        { status: UserStatus.ACTIVE },
      );
      expect(manager.insert).toHaveBeenCalledWith(
        SystemLog,
        expect.objectContaining({
          actionType: SystemActionType.READER_UNLOCK,
        }),
      );
      expect(mailQueueService.enqueueReaderUnlockedEmail).toHaveBeenCalledWith(
        'reader-1',
        'a@example.com',
        'Đã xác minh',
      );
    });

    it('rejects a reader that is not locked', async () => {
      manager.findOne.mockResolvedValueOnce(READER);

      await expect(
        service.unlock(ACTOR_ID, 'reader-1', 'x'),
      ).rejects.toMatchObject({ code: 3017 });
      expect(manager.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('subtracts ratings from books and publishers before deleting the user', async () => {
      manager.findOne.mockResolvedValueOnce(READER);
      manager.find
        .mockResolvedValueOnce([
          { id: 'review-1', bookId: 'book-2' },
          { id: 'review-2', bookId: 'book-1' },
        ])
        .mockResolvedValueOnce([
          { id: 'book-1', publisherId: 'publisher-1' },
          { id: 'book-2', publisherId: 'publisher-1' },
        ])
        .mockResolvedValueOnce([{ id: 'publisher-1' }]);

      await expect(
        service.remove(ACTOR_ID, 'reader-1', 'Vi phạm nhiều lần'),
      ).resolves.toEqual({});

      expect(manager.find).toHaveBeenNthCalledWith(1, BookReview, {
        select: { id: true, bookId: true },
        where: { userId: 'reader-1' },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.find).toHaveBeenNthCalledWith(2, Book, {
        select: { id: true, publisherId: true },
        where: { id: In(['book-2', 'book-1']) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.find).toHaveBeenNthCalledWith(3, Publisher, {
        select: { id: true },
        where: { id: In(['publisher-1']) },
        order: { id: 'ASC' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE publishers p'),
        ['reader-1'],
      );
      expect(manager.query.mock.invocationCallOrder[0]).toBeLessThan(
        manager.delete.mock.invocationCallOrder[0],
      );
      expect(manager.delete).toHaveBeenCalledWith(User, { id: 'reader-1' });
      expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
        actorId: ACTOR_ID,
        actorName: 'Quản trị viên',
        actionType: SystemActionType.READER_DELETION,
        targetId: 'reader-1',
        targetName: 'Độc giả A',
        note: 'Vi phạm nhiều lần',
      });
      expect(mailQueueService.enqueueReaderDeletedEmail).toHaveBeenCalledWith(
        'reader-1',
        'a@example.com',
        'Vi phạm nhiều lần',
      );
    });

    it('skips the rating update when the reader has no reviews', async () => {
      manager.findOne.mockResolvedValueOnce(READER);
      manager.find.mockResolvedValueOnce([]);

      await service.remove(ACTOR_ID, 'reader-1', 'Tài khoản rác');

      expect(manager.find).toHaveBeenCalledTimes(1);
      expect(manager.query).not.toHaveBeenCalled();
      expect(manager.delete).toHaveBeenCalledWith(User, { id: 'reader-1' });
    });

    it('returns 404 when there is no such reader', async () => {
      manager.findOne.mockResolvedValueOnce(null);

      await expect(
        service.remove(ACTOR_ID, 'reader-1', 'x'),
      ).rejects.toMatchObject({ code: 1003 });
      expect(manager.delete).not.toHaveBeenCalled();
      expect(mailQueueService.enqueueReaderDeletedEmail).not.toHaveBeenCalled();
    });
  });
});
