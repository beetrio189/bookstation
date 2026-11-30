import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  RATING_QUEUE,
  RatingJob,
  RatingProgress,
} from '../modules/rating/rating-queue.constants';
import { RatingScoresService } from '../modules/rating/rating-scores.service';

const progressOf = (job: Job): RatingProgress | undefined =>
  typeof job.progress === 'object'
    ? (job.progress as RatingProgress)
    : undefined;

@Processor(RATING_QUEUE, { concurrency: 1 })
export class RatingProcessor extends WorkerHost {
  private readonly logger = new Logger(RatingProcessor.name);

  constructor(private readonly ratingScoresService: RatingScoresService) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case RatingJob.RECALCULATE_SCORES:
        return this.ratingScoresService.recalculate(
          progressOf(job),
          (progress) => job.updateProgress(progress),
        );
      default:
        throw new Error(`Không có xử lý cho job ${job.name}`);
    }
  }

  @OnWorkerEvent('failed')
  async onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `Job ${job?.name} (${job?.id}) lỗi lần ${job?.attemptsMade}: ${error.message}`,
    );

    if (!job || job.attemptsMade < (job.opts.attempts ?? 1)) {
      return;
    }

    try {
      await this.ratingScoresService.giveUp(
        job.attemptsMade,
        error,
        progressOf(job),
      );
    } catch (alertError) {
      this.logger.error(`Không gửi được mail báo lỗi: ${String(alertError)}`);
    }
  }
}
