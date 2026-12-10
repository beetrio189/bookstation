import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  PAGE_VIEWS_QUEUE,
  PageViewsJob,
} from '../modules/page-views/page-views.constants';
import { PageViewsFlushService } from '../modules/page-views/page-views-flush.service';

@Processor(PAGE_VIEWS_QUEUE, { concurrency: 1 })
export class PageViewsProcessor extends WorkerHost {
  private readonly logger = new Logger(PageViewsProcessor.name);

  constructor(private readonly pageViewsFlushService: PageViewsFlushService) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case PageViewsJob.FLUSH:
        return this.pageViewsFlushService.flush();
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
