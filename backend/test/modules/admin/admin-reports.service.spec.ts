import { Repository } from 'typeorm';
import { AdminReportsService } from '../../../src/modules/admin/admin-reports.service';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { ViolationReport } from '../../../src/modules/reports/entities/violation-report.entity';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { ReportStatus } from '../../../src/utils/enums/report-status.enum';
import { ReportTargetType } from '../../../src/utils/enums/report-target-type.enum';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { UserStatus } from '../../../src/utils/enums/user-status.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

const ADMIN = { id: 'admin-1', role: RoleCode.ADMIN };
const MODERATOR = { id: 'kdv-1', role: RoleCode.MODERATOR };

const REPORT = {
  id: 'report-1',
  reporterId: 'reader-1',
  reporterName: 'Người gửi',
  targetType: ReportTargetType.USERS,
  targetId: 'reader-2',
  targetName: 'Độc giả B',
  description: 'Spam',
  status: ReportStatus.PENDING,
  createdAt: new Date('2026-12-07T00:00:00Z'),
};

describe('AdminReportsService', () => {
  const queryBuilder = {
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
    getCount: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'innerJoin',
    'leftJoin',
    'select',
    'addSelect',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'offset',
    'limit',
    'clone',
    'setParameters',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
    transaction: jest.fn(),
  };
  manager.transaction.mockImplementation(
    (work: (m: typeof manager) => unknown) => work(manager),
  );
  const mailQueueService = {
    enqueueReportResolvedEmail: jest.fn(),
    enqueueReportDismissedEmail: jest.fn(),
  };
  const service = new AdminReportsService(
    { manager } as unknown as Repository<ViolationReport>,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    manager.findOneOrFail.mockResolvedValue({ name: 'Admin' });
    queryBuilder.getCount.mockResolvedValue(0);
    queryBuilder.getRawMany.mockResolvedValue([]);
  });

  describe('list', () => {
    const page = { page: 1, limit: 20 };

    it('lists every type of the role when no type is sent', async () => {
      await service.list(MODERATOR, page);

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'report.target_type IN (:...types)',
        {
          types: [ReportTargetType.BOOK_REVIEWS, ReportTargetType.PUBLISHERS],
        },
      );
    });

    it('rejects a type outside the role with 403', async () => {
      await expect(
        service.list(ADMIN, { ...page, type: ReportTargetType.BOOK_REVIEWS }),
      ).rejects.toMatchObject({ code: ERRORS.FORBIDDEN.code });
    });

    it('filters status and whole days in Vietnam time', async () => {
      await service.list(ADMIN, {
        ...page,
        type: ReportTargetType.USERS,
        status: ReportStatus.PENDING,
        from: '2026-12-01',
        to: '2026-12-07',
      });

      expect(queryBuilder.where).toHaveBeenCalledWith(
        'report.target_type IN (:...types)',
        { types: [ReportTargetType.USERS] },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'report.status = :status',
        { status: ReportStatus.PENDING },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(
          "CAST(:from AS date)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'",
        ),
        { from: '2026-12-01' },
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        expect.stringContaining(
          "(CAST(:to AS date) + 1)::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh'",
        ),
        { to: '2026-12-07' },
      );
    });
  });

  describe('findOne', () => {
    it('hides a report of another role as 404', async () => {
      manager.findOne.mockResolvedValueOnce(REPORT);

      await expect(
        service.findOne(MODERATOR, 'report-1'),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    });

    it('returns the current reader status for a pending report', async () => {
      manager.findOne
        .mockResolvedValueOnce(REPORT)
        .mockResolvedValueOnce({ status: UserStatus.LOCKED });

      const detail = await service.findOne(ADMIN, 'report-1');

      expect(detail.target).toEqual({
        exists: true,
        status: UserStatus.LOCKED,
      });
      expect(detail).not.toHaveProperty('closedBy');
    });

    it('marks a deleted target and adds who closed the report', async () => {
      manager.findOne
        .mockResolvedValueOnce({ ...REPORT, status: ReportStatus.RESOLVED })
        .mockResolvedValueOnce(null);
      queryBuilder.getRawOne.mockResolvedValueOnce({
        closedBy: 'Admin',
        closeNote: 'Đã khóa',
        closedAt: new Date('2026-12-07T01:00:00Z'),
      });

      const detail = await service.findOne(ADMIN, 'report-1');

      expect(detail.target).toEqual({ exists: false });
      expect(detail).toMatchObject({ closedBy: 'Admin', closeNote: 'Đã khóa' });
      expect(queryBuilder.select).toHaveBeenCalledWith(
        'COALESCE(actor.name, log.actor_name)',
        'closedBy',
      );
    });

    it('returns the current review content for a moderator', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...REPORT,
        targetType: ReportTargetType.BOOK_REVIEWS,
      });
      const review = {
        rating: 1,
        comment: null,
        authorId: 'reader-2',
        authorName: 'Độc giả B',
        bookTitle: 'Dế Mèn',
        bookSlug: 'de-men',
        bookHidden: false,
      };
      queryBuilder.getRawOne.mockResolvedValueOnce(review);

      const detail = await service.findOne(MODERATOR, 'report-1');

      expect(detail.target).toEqual({ exists: true, ...review });
    });
  });

  describe('resolve / dismiss', () => {
    it('locks the report, closes it, logs, then emails the reporter', async () => {
      manager.findOne.mockResolvedValueOnce(REPORT).mockResolvedValueOnce({
        id: 'reader-1',
        notificationEmail: 'a@example.com',
        notificationEmailVerified: true,
      });

      await expect(
        service.resolve(ADMIN, 'report-1', 'Đã khóa'),
      ).resolves.toEqual({});

      expect(manager.findOne).toHaveBeenNthCalledWith(1, ViolationReport, {
        where: { id: 'report-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.update).toHaveBeenCalledWith(
        ViolationReport,
        { id: 'report-1' },
        { status: ReportStatus.RESOLVED },
      );
      expect(manager.insert).toHaveBeenCalledWith(SystemLog, {
        actorId: 'admin-1',
        actorName: 'Admin',
        actionType: SystemActionType.REPORT_RESOLUTION,
        targetId: 'report-1',
        targetName: 'Độc giả B',
        note: 'Đã khóa',
      });
      expect(mailQueueService.enqueueReportResolvedEmail).toHaveBeenCalledWith(
        'reader-1',
        'a@example.com',
        ReportTargetType.USERS,
        'Độc giả B',
      );
    });

    it('dismisses with its own log and mail, and skips a deleted reporter', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...REPORT,
        targetType: ReportTargetType.PUBLISHERS,
        reporterId: null,
      });

      await service.dismiss(MODERATOR, 'report-1', 'Không vi phạm');

      expect(manager.insert).toHaveBeenCalledWith(
        SystemLog,
        expect.objectContaining({
          actionType: SystemActionType.REPORT_DISMISSAL,
        }),
      );
      expect(manager.findOne).toHaveBeenCalledTimes(1);
      expect(
        mailQueueService.enqueueReportDismissedEmail,
      ).not.toHaveBeenCalled();
    });

    it('returns 409 for a closed report', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...REPORT,
        status: ReportStatus.DISMISSED,
      });

      await expect(
        service.resolve(ADMIN, 'report-1', 'x'),
      ).rejects.toMatchObject({ code: ERRORS.REPORT_ALREADY_CLOSED.code });
      expect(manager.update).not.toHaveBeenCalled();
    });

    it('returns 404 for a report of another role', async () => {
      manager.findOne.mockResolvedValueOnce({
        ...REPORT,
        targetType: ReportTargetType.BOOK_REVIEWS,
      });

      await expect(
        service.resolve(ADMIN, 'report-1', 'x'),
      ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    });
  });
});
