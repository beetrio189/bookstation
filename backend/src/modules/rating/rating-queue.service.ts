import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { RATING_QUEUE, RatingJob } from './rating-queue.constants';

const EVERY_SUNDAY_AT_3AM = { pattern: '0 3 * * 0', tz: 'Asia/Ho_Chi_Minh' };
export const RECALCULATE_ATTEMPTS = 3;

@Injectable()
export class RatingQueueService implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(RATING_QUEUE)
    private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      RatingJob.RECALCULATE_SCORES,
      EVERY_SUNDAY_AT_3AM,
      {
        name: RatingJob.RECALCULATE_SCORES,
        opts: {
          ...DEFAULT_JOB_OPTIONS,
          attempts: RECALCULATE_ATTEMPTS,
          backoff: { type: 'exponential', delay: 60_000 },
        },
      },
    );
  }
}
