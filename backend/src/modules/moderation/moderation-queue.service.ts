import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import {
  MODERATION_QUEUE,
  ModerationCheckReviewJobData,
  ModerationJob,
} from './moderation-queue.constants';

@Injectable()
export class ModerationQueueService {
  private readonly logger = new Logger(ModerationQueueService.name);

  constructor(
    @InjectQueue(MODERATION_QUEUE)
    private readonly queue: Queue<ModerationCheckReviewJobData>,
  ) {}

  /**
   * Đưa lời bình vừa viết/sửa cho model chấm. Gọi sau commit; không có lời bình thì
   * thôi; không đẩy được job thì chỉ ghi log (lời bình vẫn hiện, độc giả vẫn báo cáo được).
   */
  async enqueueReviewCheck(review: {
    id: string;
    comment: string | null;
  }): Promise<void> {
    if (!review.comment) {
      return;
    }

    try {
      await this.queue.add(ModerationJob.CHECK_REVIEW, { reviewId: review.id });
    } catch (error) {
      this.logger.error(
        `Không đẩy được job chấm lời bình ${review.id}: ${(error as Error).message}`,
      );
    }
  }
}
