import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { RefreshTokenService } from '../modules/auth/refresh-token.service';
import {
  MAINTENANCE_QUEUE,
  MaintenanceJob,
} from '../modules/maintenance/maintenance-queue.constants';
import { SubscriptionExpiryReminderService } from '../modules/subscriptions/subscription-expiry-reminder.service';
import { SubscriptionSyncService } from '../modules/subscriptions/subscription-sync.service';

@Processor(MAINTENANCE_QUEUE)
export class MaintenanceProcessor extends WorkerHost {
  private readonly logger = new Logger(MaintenanceProcessor.name);

  constructor(
    private readonly refreshTokenService: RefreshTokenService,
    private readonly subscriptionSyncService: SubscriptionSyncService,
    private readonly subscriptionExpiryReminderService: SubscriptionExpiryReminderService,
  ) {
    super();
  }

  async process(job: Job): Promise<void> {
    switch (job.name) {
      case MaintenanceJob.DELETE_EXPIRED_REFRESH_TOKENS:
        return this.deleteExpiredRefreshTokens();
      case MaintenanceJob.SYNC_SUBSCRIPTIONS:
        await this.subscriptionSyncService.sync();
        return;
      case MaintenanceJob.REMIND_EXPIRING_SUBSCRIPTIONS:
        await this.subscriptionExpiryReminderService.remind();
        return;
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

  private async deleteExpiredRefreshTokens(): Promise<void> {
    const deleted = await this.refreshTokenService.deleteExpired();

    this.logger.log(`Đã xóa ${deleted} refresh token hết hạn`);
  }
}
