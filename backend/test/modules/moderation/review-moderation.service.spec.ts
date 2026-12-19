import { DataSource } from 'typeorm';
import { ReviewModerationService } from '../../../src/modules/moderation/review-moderation.service';
import { ViolationReport } from '../../../src/modules/reports/entities/violation-report.entity';
import { ReportTargetType } from '../../../src/utils/enums/report-target-type.enum';

describe('ReviewModerationService', () => {
  const queryBuilder = { getRawOne: jest.fn() } as Record<string, jest.Mock>;
  for (const method of ['innerJoin', 'select', 'addSelect', 'where']) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const manager = {
    insert: jest.fn(),
    createQueryBuilder: jest.fn(() => queryBuilder),
  };
  const service = new ReviewModerationService({
    manager,
  } as unknown as DataSource);
  const fetchMock = jest.fn();

  const replyWith = (label: string, ok = true) =>
    fetchMock.mockResolvedValueOnce({
      ok,
      status: ok ? 200 : 503,
      json: () => Promise.resolve({ label }),
    });

  beforeEach(() => {
    jest.clearAllMocks();
    global.fetch = fetchMock as unknown as typeof fetch;
    queryBuilder.getRawOne.mockResolvedValue({
      comment: 'đồ ngu',
      authorName: 'Độc giả A',
      bookTitle: 'Dế Mèn',
    });
  });

  it('sends the current comment and files a report from "Hệ thống moderation" for HATE', async () => {
    replyWith('HATE');

    await service.checkReview('review-1');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringMatching(/\/classify$/),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ text: 'đồ ngu' }),
      }),
    );
    expect(manager.insert).toHaveBeenCalledWith(ViolationReport, {
      reporterId: null,
      reporterName: 'Hệ thống moderation',
      targetType: ReportTargetType.BOOK_REVIEWS,
      targetId: 'review-1',
      targetName: 'Độc giả A tại Dế Mèn',
      description: 'Model gắn nhãn HATE',
    });
  });

  it('files a report for OFFENSIVE too', async () => {
    replyWith('OFFENSIVE');

    await service.checkReview('review-1');

    expect(manager.insert).toHaveBeenCalledWith(
      ViolationReport,
      expect.objectContaining({ description: 'Model gắn nhãn OFFENSIVE' }),
    );
  });

  it('does nothing for CLEAN', async () => {
    replyWith('CLEAN');

    await service.checkReview('review-1');

    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('skips a review that is gone or has no comment any more', async () => {
    queryBuilder.getRawOne.mockResolvedValueOnce(undefined);
    await service.checkReview('review-1');
    queryBuilder.getRawOne.mockResolvedValueOnce({
      comment: null,
      authorName: 'A',
      bookTitle: 'B',
    });
    await service.checkReview('review-1');

    expect(fetchMock).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('throws when the moderation container fails so the job is retried', async () => {
    replyWith('', false);

    await expect(service.checkReview('review-1')).rejects.toThrow('503');
    expect(manager.insert).not.toHaveBeenCalled();
  });
});
