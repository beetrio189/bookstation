import { DataSource } from 'typeorm';
import { writeSystemLog } from '../../../src/modules/admin/write-system-log';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { findPublisherId } from '../../../src/modules/publishers/find-publisher-id';
import { PublisherReportsService } from '../../../src/modules/publishers/publisher-reports.service';
import { ViolationReport } from '../../../src/modules/reports/entities/violation-report.entity';
import { ReportStatus } from '../../../src/utils/enums/report-status.enum';
import { ReportTargetType } from '../../../src/utils/enums/report-target-type.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

jest.mock('../../../src/modules/publishers/find-publisher-id');
jest.mock('../../../src/modules/admin/write-system-log');

describe('PublisherReportsService', () => {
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
    'setLock',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    findOne: jest.fn(),
    update: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const dataSource = {
    manager,
    transaction: jest.fn((work: (m: typeof manager) => unknown) =>
      work(manager),
    ),
  };
  const mailQueueService = {
    enqueueReportResolvedEmail: jest.fn(),
    enqueueReportDismissedEmail: jest.fn(),
  };
  const service = new PublisherReportsService(
    dataSource as unknown as DataSource,
    mailQueueService as unknown as MailQueueService,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
    queryBuilder.getCount.mockResolvedValue(0);
    queryBuilder.getRawMany.mockResolvedValue([]);
  });

  it('lists only book reports of the editor publisher', async () => {
    await service.list('editor-user', { page: 1, limit: 20 });

    expect(findPublisherId).toHaveBeenCalledWith(manager, 'editor-user', false);
    expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
      expect.anything(),
      'book',
      'book.id = report.target_id',
    );
    expect(queryBuilder.where).toHaveBeenCalledWith(
      'report.target_type = :type',
      { type: ReportTargetType.BOOKS },
    );
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'book.publisher_id = :publisherId',
      { publisherId: 'publisher-1' },
    );
  });

  it('returns 404 when the report is not about a book of this publisher', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(undefined);

    await expect(
      service.findOne('editor-user', 'report-1'),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
  });

  it('adds who closed a closed report', async () => {
    queryBuilder.getRawOne
      .mockResolvedValueOnce({ id: 'report-1', status: ReportStatus.RESOLVED })
      .mockResolvedValueOnce({ closedBy: 'BTV A', closeNote: 'Đã ẩn' });

    await expect(service.findOne('editor-user', 'report-1')).resolves.toEqual({
      id: 'report-1',
      status: ReportStatus.RESOLVED,
      closedBy: 'BTV A',
      closeNote: 'Đã ẩn',
    });
  });

  it('locks only the report row, closes it, logs, then emails the reporter', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({
      reporterId: 'reader-1',
      targetName: 'Dế Mèn',
      status: ReportStatus.PENDING,
    });
    manager.findOne.mockResolvedValueOnce({
      id: 'reader-1',
      notificationEmail: 'a@example.com',
      notificationEmailVerified: true,
    });

    await expect(
      service.dismiss('editor-user', 'report-1', 'Không vi phạm'),
    ).resolves.toEqual({});

    expect(queryBuilder.setLock).toHaveBeenCalledWith(
      'pessimistic_write',
      undefined,
      ['report'],
    );
    expect(manager.update).toHaveBeenCalledWith(
      ViolationReport,
      { id: 'report-1' },
      { status: ReportStatus.DISMISSED },
    );
    expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
      actionType: SystemActionType.REPORT_DISMISSAL,
      targetId: 'report-1',
      targetName: 'Dế Mèn',
      note: 'Không vi phạm',
    });
    expect(mailQueueService.enqueueReportDismissedEmail).toHaveBeenCalledWith(
      'reader-1',
      'a@example.com',
      ReportTargetType.BOOKS,
      'Dế Mèn',
    );
  });

  it('returns 409 for a closed report', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({
      reporterId: 'reader-1',
      targetName: 'Dế Mèn',
      status: ReportStatus.RESOLVED,
    });

    await expect(
      service.resolve('editor-user', 'report-1', 'x'),
    ).rejects.toMatchObject({ code: ERRORS.REPORT_ALREADY_CLOSED.code });
    expect(manager.update).not.toHaveBeenCalled();
  });
});
