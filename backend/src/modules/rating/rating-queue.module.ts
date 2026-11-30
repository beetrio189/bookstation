import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { RATING_QUEUE } from './rating-queue.constants';
import { RatingQueueService } from './rating-queue.service';

@Module({
  imports: [
    BullModule.registerQueue({
      name: RATING_QUEUE,
      defaultJobOptions: DEFAULT_JOB_OPTIONS,
    }),
  ],
  providers: [RatingQueueService],
  exports: [BullModule],
})
export class RatingQueueModule {}
