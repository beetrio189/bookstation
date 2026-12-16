import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import { Queue } from 'bullmq';
import { ReportTargetType } from '../../utils/enums/report-target-type.enum';
import {
  AccountCredentialsJobData,
  AccountDeletedJobData,
  AccountType,
  MAIL_QUEUE,
  MailJob,
  MailJobData,
  PasswordChangedJobData,
  PlanDeletedNoticeJobData,
  PlanUpdatedJobData,
  PlanUpdatedNoticeJobData,
  PublisherStatusJobData,
  RatingRecalculateAlertJobData,
  ReaderStatusJobData,
  ReportClosedJobData,
  ReportReceivedJobData,
  ReviewDeletedJobData,
  SubscriptionExpiredJobData,
  SubscriptionExpiringJobData,
} from './mail-queue.constants';

@Injectable()
export class MailQueueService {
  constructor(
    @InjectQueue(MAIL_QUEUE)
    private readonly queue: Queue<MailJobData | PlanUpdatedJobData>,
  ) {}

  async enqueueVerificationEmail(userId: string, email: string): Promise<void> {
    await this.queue.add(MailJob.VERIFY_EMAIL, { userId, email });
  }

  async enqueuePasswordResetEmail(
    userId: string,
    email: string,
  ): Promise<void> {
    await this.queue.add(MailJob.RESET_PASSWORD, { userId, email });
  }

  async enqueuePasswordChangedEmail(
    userId: string,
    email: string,
  ): Promise<void> {
    const data: PasswordChangedJobData = {
      userId,
      email,
      changedAt: new Date().toISOString(),
    };

    await this.queue.add(MailJob.PASSWORD_CHANGED, data);
  }

  async enqueueAccountCredentialsEmail(
    userId: string,
    email: string,
    accountType: AccountType,
  ): Promise<void> {
    const data: AccountCredentialsJobData = { userId, email, accountType };

    await this.queue.add(MailJob.ACCOUNT_CREDENTIALS, data);
  }

  async enqueueAccountPasswordResetEmail(
    userId: string,
    email: string,
    accountType: AccountType,
    reason?: string,
  ): Promise<void> {
    const data: AccountCredentialsJobData = {
      userId,
      email,
      accountType,
      ...(reason && { reason }),
    };

    await this.queue.add(MailJob.ACCOUNT_PASSWORD_RESET, data);
  }

  async enqueuePublisherLockedEmail(
    userId: string,
    email: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    const data: PublisherStatusJobData = {
      userId,
      email,
      publisherName,
      reason,
    };

    await this.queue.add(MailJob.PUBLISHER_LOCKED, data);
  }

  async enqueuePublisherUnlockedEmail(
    userId: string,
    email: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    const data: PublisherStatusJobData = {
      userId,
      email,
      publisherName,
      reason,
    };

    await this.queue.add(MailJob.PUBLISHER_UNLOCKED, data);
  }

  async enqueuePublisherSuspendedEmail(
    userId: string,
    email: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    const data: PublisherStatusJobData = {
      userId,
      email,
      publisherName,
      reason,
    };

    await this.queue.add(MailJob.PUBLISHER_SUSPENDED, data);
  }

  async enqueuePublisherUnsuspendedEmail(
    userId: string,
    email: string,
    publisherName: string,
    reason: string,
  ): Promise<void> {
    const data: PublisherStatusJobData = {
      userId,
      email,
      publisherName,
      reason,
    };

    await this.queue.add(MailJob.PUBLISHER_UNSUSPENDED, data);
  }

  async enqueueReaderLockedEmail(
    userId: string,
    email: string,
    reason: string,
  ): Promise<void> {
    const data: ReaderStatusJobData = { userId, email, reason };

    await this.queue.add(MailJob.READER_LOCKED, data);
  }

  async enqueueReaderUnlockedEmail(
    userId: string,
    email: string,
    reason: string,
  ): Promise<void> {
    const data: ReaderStatusJobData = { userId, email, reason };

    await this.queue.add(MailJob.READER_UNLOCKED, data);
  }

  async enqueueReaderDeletedEmail(
    userId: string,
    email: string,
    reason: string,
  ): Promise<void> {
    const data: ReaderStatusJobData = { userId, email, reason };

    await this.queue.add(MailJob.READER_DELETED, data);
  }

  async enqueueReviewDeletedEmail(data: ReviewDeletedJobData): Promise<void> {
    await this.queue.add(MailJob.REVIEW_DELETED, data);
  }

  async enqueueReportReceivedEmail(data: ReportReceivedJobData): Promise<void> {
    await this.queue.add(MailJob.REPORT_RECEIVED, data);
  }

  // Báo người gửi khiếu nại, không kèm ghi chú của người xử lý
  async enqueueReportResolvedEmail(
    userId: string,
    email: string,
    targetType: ReportTargetType,
    targetName: string,
  ): Promise<void> {
    const data: ReportClosedJobData = { userId, email, targetType, targetName };

    await this.queue.add(MailJob.REPORT_RESOLVED, data);
  }

  async enqueueReportDismissedEmail(
    userId: string,
    email: string,
    targetType: ReportTargetType,
    targetName: string,
  ): Promise<void> {
    const data: ReportClosedJobData = { userId, email, targetType, targetName };

    await this.queue.add(MailJob.REPORT_DISMISSED, data);
  }

  async enqueueAccountDeletedEmail(
    userId: string,
    email: string,
    accountType: AccountType,
  ): Promise<void> {
    const data: AccountDeletedJobData = { userId, email, accountType };

    await this.queue.add(MailJob.ACCOUNT_DELETED, data);
  }

  async enqueuePlanUpdated(planId: string): Promise<void> {
    const data: PlanUpdatedJobData = { planId };

    await this.queue.add(MailJob.PLAN_UPDATED, data);
  }

  async enqueuePlanUpdatedNotices(
    notices: PlanUpdatedNoticeJobData[],
  ): Promise<void> {
    await this.queue.addBulk(
      notices.map((data) => ({ name: MailJob.PLAN_UPDATED_NOTICE, data })),
    );
  }

  async enqueuePlanDeletedNotices(
    notices: PlanDeletedNoticeJobData[],
  ): Promise<void> {
    await this.queue.addBulk(
      notices.map((data) => ({ name: MailJob.PLAN_DELETED_NOTICE, data })),
    );
  }

  async enqueueSubscriptionExpiringNotices(
    notices: SubscriptionExpiringJobData[],
  ): Promise<void> {
    await this.queue.addBulk(
      notices.map((data) => ({ name: MailJob.SUBSCRIPTION_EXPIRING, data })),
    );
  }

  async enqueueSubscriptionExpiredNotice(
    data: SubscriptionExpiredJobData,
  ): Promise<void> {
    await this.queue.add(MailJob.SUBSCRIPTION_EXPIRED, data);
  }

  async enqueueRatingRecalculateAlerts(
    alerts: RatingRecalculateAlertJobData[],
  ): Promise<void> {
    await this.queue.addBulk(
      alerts.map((data) => ({ name: MailJob.RATING_RECALCULATE_ALERT, data })),
    );
  }
}
