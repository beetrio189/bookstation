import {
  SETTING_DEFAULTS,
  type SettingName,
} from '../../../src/modules/settings/settings.constants';
import { SettingsService } from '../../../src/modules/settings/settings.service';
import { Repository } from 'typeorm';
import { MailQueueService } from '../../../src/modules/mail/mail-queue.service';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { ViolationReport } from '../../../src/modules/reports/entities/violation-report.entity';
import { ReportsService } from '../../../src/modules/reports/reports.service';
import { User } from '../../../src/modules/users/entities/user.entity';
import { PublisherStatus } from '../../../src/utils/enums/publisher-status.enum';
import { ReportTargetType } from '../../../src/utils/enums/report-target-type.enum';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

const REPORTER = {
  id: 'reader-1',
  name: 'Người gửi',
  notificationEmail: 'a@example.com',
  notificationEmailVerified: true,
};
const TARGET_ID = '01900000-0000-7000-8000-000000000001';

describe('ReportsService', () => {
  const queryBuilder = { getRawOne: jest.fn() } as Record<string, jest.Mock>;
  for (const method of [
    'innerJoin',
    'select',
    'addSelect',
    'where',
    'andWhere',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const manager = {
    count: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    insert: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const mailQueueService = { enqueueReportReceivedEmail: jest.fn() };
  const settingsService = {
    get: jest.fn((name: SettingName) =>
      Promise.resolve(SETTING_DEFAULTS[name]),
    ),
  };
  const service = new ReportsService(
    { manager } as unknown as Repository<ViolationReport>,
    mailQueueService as unknown as MailQueueService,
    settingsService as unknown as SettingsService,
  );

  const report = (targetType: ReportTargetType, targetId = TARGET_ID) =>
    service.create('reader-1', {
      targetType,
      targetId,
      description: 'Spam',
    });

  beforeEach(() => {
    jest.clearAllMocks();
    manager.count.mockResolvedValue(0);
    manager.findOneOrFail.mockResolvedValue(REPORTER);
  });

  it('saves a book report with both names, then emails a confirmation', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({ title: 'Dế Mèn' });

    await expect(report(ReportTargetType.BOOKS)).resolves.toEqual({});

    expect(manager.insert).toHaveBeenCalledWith(ViolationReport, {
      reporterId: 'reader-1',
      reporterName: 'Người gửi',
      targetType: ReportTargetType.BOOKS,
      targetId: TARGET_ID,
      targetName: 'Dế Mèn',
      description: 'Spam',
    });
    expect(mailQueueService.enqueueReportReceivedEmail).toHaveBeenCalledWith({
      userId: 'reader-1',
      email: 'a@example.com',
      targetType: ReportTargetType.BOOKS,
      targetName: 'Dế Mèn',
      description: 'Spam',
    });
  });

  it('counts reports of the last 24 hours and stops at 20', async () => {
    manager.count.mockResolvedValueOnce(20);

    await expect(report(ReportTargetType.BOOKS)).rejects.toMatchObject({
      code: ERRORS.REPORT_DAILY_LIMIT.code,
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('returns 404 for a hidden or missing book', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(undefined);

    await expect(report(ReportTargetType.BOOKS)).rejects.toMatchObject({
      code: ERRORS.NOT_FOUND.code,
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('names a review "<author> tại <book>", including star-only reviews', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({
      authorId: 'reader-2',
      authorName: 'Độc giả B',
      bookTitle: 'Dế Mèn',
    });

    await report(ReportTargetType.BOOK_REVIEWS);

    expect(manager.insert).toHaveBeenCalledWith(
      ViolationReport,
      expect.objectContaining({ targetName: 'Độc giả B tại Dế Mèn' }),
    );
  });

  it('rejects a report on your own review', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce({
      authorId: 'reader-1',
      authorName: 'Người gửi',
      bookTitle: 'Dế Mèn',
    });

    await expect(report(ReportTargetType.BOOK_REVIEWS)).rejects.toMatchObject({
      code: ERRORS.REPORT_SELF.code,
    });
  });

  it('rejects a report on yourself without reading the target', async () => {
    await expect(
      report(ReportTargetType.USERS, 'reader-1'),
    ).rejects.toMatchObject({ code: ERRORS.REPORT_SELF.code });
    expect(manager.findOne).not.toHaveBeenCalled();
  });

  it('only reports readers (locked ones too)', async () => {
    manager.findOne.mockResolvedValueOnce({ name: 'Độc giả B' });

    await report(ReportTargetType.USERS);

    expect(manager.findOne).toHaveBeenCalledWith(User, {
      select: { name: true },
      where: { id: TARGET_ID, role: RoleCode.READER },
    });
  });

  it('reports a publisher that is not suspended, by its display name', async () => {
    manager.findOne.mockResolvedValueOnce({ publisherName: 'NXB Kim Đồng' });

    await report(ReportTargetType.PUBLISHERS);

    expect(manager.findOne).toHaveBeenCalledWith(Publisher, {
      select: { publisherName: true },
      where: { id: TARGET_ID, status: PublisherStatus.ACTIVE },
    });
    expect(manager.insert).toHaveBeenCalledWith(
      ViolationReport,
      expect.objectContaining({ targetName: 'NXB Kim Đồng' }),
    );
  });

  it('still saves but sends no email to an unverified address', async () => {
    manager.findOneOrFail.mockResolvedValueOnce({
      ...REPORTER,
      notificationEmailVerified: false,
    });
    manager.findOne.mockResolvedValueOnce({ name: 'Độc giả B' });

    await report(ReportTargetType.USERS);

    expect(manager.insert).toHaveBeenCalled();
    expect(mailQueueService.enqueueReportReceivedEmail).not.toHaveBeenCalled();
  });
});
