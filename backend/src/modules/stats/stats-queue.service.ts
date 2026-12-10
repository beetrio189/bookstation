import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { STATS_QUEUE, StatsJob } from './stats-queue.constants';

// Cùng giờ với job đổ lượt xem: 0h, 6h, 12h, 18h giờ VN
const EVERY_6_HOURS = { pattern: '0 0,6,12,18 * * *', tz: 'Asia/Ho_Chi_Minh' };

@Injectable()
export class StatsQueueService implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(STATS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(
      StatsJob.REFRESH_RATING_STATS,
      EVERY_6_HOURS,
      {
        name: StatsJob.REFRESH_RATING_STATS,
        opts: {
          ...DEFAULT_JOB_OPTIONS,
          backoff: { type: 'exponential', delay: 60_000 },
        },
      },
    );
  }
}
