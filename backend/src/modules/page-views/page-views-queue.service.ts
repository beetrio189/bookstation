import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { Queue } from 'bullmq';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { PAGE_VIEWS_QUEUE, PageViewsJob } from './page-views.constants';

const EVERY_6_HOURS = { pattern: '0 0,6,12,18 * * *', tz: 'Asia/Ho_Chi_Minh' };

@Injectable()
export class PageViewsQueueService implements OnApplicationBootstrap {
  constructor(
    @InjectQueue(PAGE_VIEWS_QUEUE)
    private readonly queue: Queue,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue.upsertJobScheduler(PageViewsJob.FLUSH, EVERY_6_HOURS, {
      name: PageViewsJob.FLUSH,
      opts: {
        ...DEFAULT_JOB_OPTIONS,
        backoff: { type: 'exponential', delay: 60_000 },
      },
    });
  }
}
