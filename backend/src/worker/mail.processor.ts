import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import {
  AccountCredentialsJobData,
  AccountDeletedJobData,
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
  SubscriptionExpiredJobData,
  SubscriptionExpiringJobData,
  ReportReceivedJobData,
  ReviewDeletedJobData,
} from '../modules/mail/mail-queue.constants';
import { MailService } from '../modules/mail/mail.service';
import { NewPasswordMailService } from '../modules/auth/new-password-mail.service';
import { PlanNoticeService } from '../modules/subscriptions/plan-notice.service';
import { TokenMailService } from '../modules/auth/token-mail.service';

// Giới hạn 2req/s cho con resend (đọc trên doc thì hình như max là 10req/s?)
@Processor(MAIL_QUEUE, {
  concurrency: 2,
  limiter: { max: 2, duration: 1000 },
})
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(
    private readonly mailService: MailService,
    private readonly tokenMailService: TokenMailService,
    private readonly newPasswordMailService: NewPasswordMailService,
    private readonly planNoticeService: PlanNoticeService,
  ) {
    super();
  }

  async process(job: Job<MailJobData>): Promise<void> {
    switch (job.name) {
      case MailJob.VERIFY_EMAIL:
        return this.tokenMailService.sendVerificationEmail(job.data);
      case MailJob.RESET_PASSWORD:
        return this.tokenMailService.sendPasswordResetEmail(job.data);
      case MailJob.PASSWORD_CHANGED: {
        const { email, changedAt } = job.data as PasswordChangedJobData;

        return this.mailService.sendPasswordChangedEmail(
          email,
          new Date(changedAt),
        );
      }
      case MailJob.ACCOUNT_CREDENTIALS:
        return this.newPasswordMailService.sendAccountCredentials(
          job as Job<AccountCredentialsJobData>,
        );
      case MailJob.ACCOUNT_PASSWORD_RESET:
        return this.newPasswordMailService.sendAccountPasswordReset(
          job as Job<AccountCredentialsJobData>,
        );
      case MailJob.ACCOUNT_DELETED: {
        const { email, accountType } = job.data as AccountDeletedJobData;

        return this.mailService.sendAccountDeletedEmail(email, accountType);
      }
      case MailJob.PUBLISHER_LOCKED: {
        const { email, publisherName, reason } =
          job.data as PublisherStatusJobData;

        return this.mailService.sendPublisherLockedEmail(
          email,
          publisherName,
          reason,
        );
      }
      case MailJob.PUBLISHER_UNLOCKED: {
        const { email, publisherName, reason } =
          job.data as PublisherStatusJobData;

        return this.mailService.sendPublisherUnlockedEmail(
          email,
          publisherName,
          reason,
        );
      }
      case MailJob.PUBLISHER_SUSPENDED: {
        const { email, publisherName, reason } =
          job.data as PublisherStatusJobData;

        return this.mailService.sendPublisherSuspendedEmail(
          email,
          publisherName,
          reason,
        );
      }
      case MailJob.PUBLISHER_UNSUSPENDED: {
        const { email, publisherName, reason } =
          job.data as PublisherStatusJobData;

        return this.mailService.sendPublisherUnsuspendedEmail(
          email,
          publisherName,
          reason,
        );
      }
      case MailJob.PLAN_UPDATED:
        return this.planNoticeService.fanOutPlanUpdated(
          (job.data as unknown as PlanUpdatedJobData).planId,
        );
      case MailJob.PLAN_UPDATED_NOTICE: {
        const { email, plan, oldPlanName, periodEndsAt } =
          job.data as PlanUpdatedNoticeJobData;

        return this.mailService.sendPlanUpdatedEmail(
          email,
          plan,
          oldPlanName && periodEndsAt
            ? { planName: oldPlanName, periodEndsAt: new Date(periodEndsAt) }
            : undefined,
        );
      }
      case MailJob.PLAN_DELETED_NOTICE: {
        const { email, planName, periodEndsAt } =
          job.data as PlanDeletedNoticeJobData;

        return this.mailService.sendPlanDeletedEmail(
          email,
          planName,
          new Date(periodEndsAt),
        );
      }
      case MailJob.RATING_RECALCULATE_ALERT: {
        const { email, failedAt, ...alert } =
          job.data as RatingRecalculateAlertJobData;

        return this.mailService.sendRatingRecalculateAlertEmail(email, {
          ...alert,
          failedAt: new Date(failedAt),
        });
      }
      case MailJob.READER_LOCKED: {
        const { email, reason } = job.data as ReaderStatusJobData;

        return this.mailService.sendReaderLockedEmail(email, reason);
      }
      case MailJob.READER_UNLOCKED: {
        const { email, reason } = job.data as ReaderStatusJobData;

        return this.mailService.sendReaderUnlockedEmail(email, reason);
      }
      case MailJob.READER_DELETED: {
        const { email, reason } = job.data as ReaderStatusJobData;

        return this.mailService.sendReaderDeletedEmail(email, reason);
      }
      case MailJob.REVIEW_DELETED: {
        const { email, bookTitle, reason } = job.data as ReviewDeletedJobData;

        return this.mailService.sendReviewDeletedEmail(
          email,
          bookTitle,
          reason,
        );
      }
      case MailJob.REPORT_RECEIVED: {
        const { email, targetType, targetName, description } =
          job.data as ReportReceivedJobData;

        return this.mailService.sendReportReceivedEmail(
          email,
          targetType,
          targetName,
          description,
        );
      }
      case MailJob.REPORT_RESOLVED:
      case MailJob.REPORT_DISMISSED: {
        const { email, targetType, targetName } =
          job.data as ReportClosedJobData;

        return this.mailService.sendReportClosedEmail(
          email,
          targetType,
          targetName,
          job.name === MailJob.REPORT_RESOLVED,
        );
      }
      case MailJob.SUBSCRIPTION_EXPIRING: {
        const { email, periodEndsAt, ...notice } =
          job.data as SubscriptionExpiringJobData;

        return this.mailService.sendSubscriptionExpiringEmail(email, {
          ...notice,
          periodEndsAt: new Date(periodEndsAt),
        });
      }
      case MailJob.SUBSCRIPTION_EXPIRED: {
        const { email, endedAt, nextPlanName, nextStartsAt, ...notice } =
          job.data as SubscriptionExpiredJobData;

        return this.mailService.sendSubscriptionExpiredEmail(email, {
          ...notice,
          endedAt: new Date(endedAt),
          ...(nextPlanName &&
            nextStartsAt && {
              next: {
                planName: nextPlanName,
                startsAt: new Date(nextStartsAt),
              },
            }),
        });
      }
      default:
        throw new Error(`Không có xử lý cho job ${job.name}`);
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<MailJobData>) {
    this.logger.log(
      job.data.userId
        ? `Job ${job.name} (${job.id}) gửi xong cho user ${job.data.userId}`
        : `Job ${job.name} (${job.id}) xong`,
    );
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job | undefined, error: Error) {
    this.logger.error(
      `Job ${job?.name} (${job?.id}) lỗi lần ${job?.attemptsMade}: ${error.message}`,
    );
  }
}
