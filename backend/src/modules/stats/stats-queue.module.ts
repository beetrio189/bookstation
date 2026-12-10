import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { STATS_QUEUE } from './stats-queue.constants';
import { StatsQueueService } from './stats-queue.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: STATS_QUEUE,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    }),
  ],
  providers: [StatsQueueService],
  exports: [BullModule],
})
export class StatsQueueModule {}
