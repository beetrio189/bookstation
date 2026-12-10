import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { PAGE_VIEWS_QUEUE } from './page-views.constants';
import { PageViewsQueueService } from './page-views-queue.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: PAGE_VIEWS_QUEUE,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    }),
  ],
  providers: [PageViewsQueueService],
  exports: [BullModule],
})
export class PageViewsQueueModule {}
