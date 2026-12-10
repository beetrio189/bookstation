import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RatingStatsRefreshService } from '../modules/stats/rating-stats-refresh.service';
import { STATS_QUEUE, StatsJob } from '../modules/stats/stats-queue.constants';

@Processor(STATS_QUEUE, { concurrency: 1 })
export class StatsProcessor extends WorkerHost {
  private readonly logger = new Logger(StatsProcessor.name);

  constructor(
    private readonly ratingStatsRefreshService: RatingStatsRefreshService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case StatsJob.REFRESH_RATING_STATS:
        return this.ratingStatsRefreshService.refresh();
      default:
        throw new Error(`Không có xử lý cho job ${job.name}`);
    }
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `Job ${job?.name} (${job?.id}) lỗi lần ${job?.attemptsMade}: ${error.message}`,
    );
  }
}
