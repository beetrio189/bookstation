import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RatingJob } from '../../src/modules/rating/rating-queue.constants';
import { RatingScoresService } from '../../src/modules/rating/rating-scores.service';
import { RatingProcessor } from '../../src/worker/rating.processor';

const progress = {
  m: 3.85,
  c: 2,
  oldM: 3,
  oldC: 5,
  lastId: 'id-5000',
  updated: 4990,
};
const job = (name: string, attemptsMade = 1, jobProgress: unknown = 0) =>
  ({
    id: '1',
    name,
    attemptsMade,
    progress: jobProgress,
    opts: { attempts: 3 },
    updateProgress: jest.fn(),
  }) as unknown as Job;

describe('RatingProcessor', () => {
  const ratingScoresService = {
    recalculate: jest.fn(),
    giveUp: jest.fn(),
  };
  const processor = new RatingProcessor(
    ratingScoresService as unknown as RatingScoresService,
  );

  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });

  it('starts from scratch when the job has no progress yet', async () => {
    await processor.process(job(RatingJob.RECALCULATE_SCORES));

    expect(ratingScoresService.recalculate).toHaveBeenCalledWith(
      undefined,
      expect.any(Function),
    );
  });

  it('resumes from the progress of the previous attempt and saves progress on the job', async () => {
    const retry = job(RatingJob.RECALCULATE_SCORES, 1, progress);

    await processor.process(retry);

    const [given, save] = ratingScoresService.recalculate.mock.calls[0] as [
      unknown,
      (p: unknown) => Promise<void>,
    ];
    expect(given).toEqual(progress);
    await save(progress);
    expect(retry.updateProgress).toHaveBeenCalledWith(progress);
  });

  it('rejects an unknown job', async () => {
    await expect(processor.process(job('unknown'))).rejects.toThrow(
      'Không có xử lý cho job unknown',
    );
  });

  it('does not mail while retries are left', async () => {
    await processor.onFailed(
      job(RatingJob.RECALCULATE_SCORES, 2),
      new Error('x'),
    );

    expect(ratingScoresService.giveUp).not.toHaveBeenCalled();
  });

  it('mails admins once the last attempt fails', async () => {
    const error = new Error('db down');

    await processor.onFailed(
      job(RatingJob.RECALCULATE_SCORES, 3, progress),
      error,
    );

    expect(ratingScoresService.giveUp).toHaveBeenCalledWith(3, error, progress);
  });
});
