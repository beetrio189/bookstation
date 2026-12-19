import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  MODERATION_QUEUE,
  ModerationCheckReviewJobData,
  ModerationJob,
} from '../modules/moderation/moderation-queue.constants';
import { ReviewModerationService } from '../modules/moderation/review-moderation.service';

@Processor(MODERATION_QUEUE)
export class ModerationProcessor extends WorkerHost {
  private readonly logger = new Logger(ModerationProcessor.name);

  constructor(
    private readonly reviewModerationService: ReviewModerationService,
  ) {
    super();
  }

  async process(job: Job<ModerationCheckReviewJobData>): Promise<void> {
    switch (job.name) {
      case ModerationJob.CHECK_REVIEW:
        return this.reviewModerationService.checkReview(job.data.reviewId);
      default:
        throw new Error(`Không có xử lý cho job ${job.name}`);
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<ModerationCheckReviewJobData> | undefined, error: Error) {
    this.logger.error(
      `Chấm lời bình ${job?.data.reviewId} lỗi lần ${job?.attemptsMade}: ${error.message}`,
    );
  }
}
