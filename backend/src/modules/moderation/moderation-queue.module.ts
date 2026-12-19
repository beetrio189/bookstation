import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DEFAULT_JOB_OPTIONS } from '../../libs/bullmq.config';
import { MODERATION_QUEUE } from './moderation-queue.constants';
import { ModerationQueueService } from './moderation-queue.service';

// Container moderation có thể đang nạp/tải model: thử lại thưa dần (~2,5 phút)
@Module({
  imports: [
    BullModule.registerQueue({
      name: MODERATION_QUEUE,
      defaultJobOptions: {
        ...DEFAULT_JOB_OPTIONS,
        attempts: 6,
        backoff: { type: 'exponential', delay: 5000 },
      },
    }),
  ],
  providers: [ModerationQueueService],
  exports: [BullModule, ModerationQueueService],
})
export class ModerationQueueModule {}
