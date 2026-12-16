import { ReportTargetType } from '../../utils/enums/report-target-type.enum';

export const MAIL_QUEUE = 'mail';

export enum MailJob {
  VERIFY_EMAIL = 'verify-email',
  RESET_PASSWORD = 'reset-password',
  PASSWORD_CHANGED = 'password-changed',
  ACCOUNT_CREDENTIALS = 'account-credentials',
  ACCOUNT_PASSWORD_RESET = 'account-password-reset',
  PUBLISHER_LOCKED = 'publisher-locked',
  PUBLISHER_UNLOCKED = 'publisher-unlocked',
  PUBLISHER_SUSPENDED = 'publisher-suspended',
  PUBLISHER_UNSUSPENDED = 'publisher-unsuspended',
  ACCOUNT_DELETED = 'account-deleted',
  PLAN_UPDATED = 'plan-updated',
  PLAN_UPDATED_NOTICE = 'plan-updated-notice',
  PLAN_DELETED_NOTICE = 'plan-deleted-notice',
  RATING_RECALCULATE_ALERT = 'rating-recalculate-alert',
  READER_LOCKED = 'reader-locked',
  READER_UNLOCKED = 'reader-unlocked',
  READER_DELETED = 'reader-deleted',
  REVIEW_DELETED = 'review-deleted',
  REPORT_RECEIVED = 'report-received',
  REPORT_RESOLVED = 'report-resolved',
  REPORT_DISMISSED = 'report-dismissed',
  SUBSCRIPTION_EXPIRING = 'subscription-expiring',
  SUBSCRIPTION_EXPIRED = 'subscription-expired',
}

export type AccountType = 'publisher' | 'editor' | 'moderator' | 'sales';

export interface MailJobData {
  userId: string;
  email: string;
}

export interface PasswordChangedJobData extends MailJobData {
  changedAt: string;
}

export interface AccountCredentialsJobData extends MailJobData {
  accountType: AccountType;
  reason?: string;
}

export interface PublisherStatusJobData extends MailJobData {
  publisherName: string;
  reason: string;
}

export interface ReaderStatusJobData extends MailJobData {
  reason: string;
}

export interface ReviewDeletedJobData extends MailJobData {
  bookTitle: string;
  reason: string;
}

export interface ReportClosedJobData extends MailJobData {
  targetType: ReportTargetType;
  targetName: string;
}

export interface ReportReceivedJobData extends ReportClosedJobData {
  description: string;
}

export interface AccountDeletedJobData extends MailJobData {
  accountType: AccountType;
}

export interface PlanUpdatedJobData {
  planId: string;
}

export interface PlanSnapshot {
  name: string;
  price: number;
  bookLimit: number;
  editorLimit: number;
}

export interface PlanUpdatedNoticeJobData extends MailJobData {
  plan: PlanSnapshot;
  isFree: boolean;
  oldPlanName?: string;
  periodEndsAt?: string;
}

export interface PlanDeletedNoticeJobData extends MailJobData {
  planName: string;
  periodEndsAt: string;
}

export interface FreePlanUsage {
  freeBookLimit: number;
  freeEditorLimit: number;
  bookCount: number;
  editorCount: number;
}

export interface SubscriptionExpiringJobData
  extends MailJobData, FreePlanUsage {
  planName: string;
  periodEndsAt: string;
  daysLeft: number;
}

export interface SubscriptionExpiredJobData extends MailJobData, FreePlanUsage {
  planName: string;
  endedAt: string;
  nextPlanName?: string;
  nextStartsAt?: string;
}

export interface RatingRecalculateProgress {
  m: number;
  c: number;
  oldM: number;
  oldC: number;
  updated: number;
  // Đã trả m, C về oldM, oldC chưa
  restored: boolean;
}

export interface RatingRecalculateAlertJobData extends MailJobData {
  failedAt: string;
  attempts: number;
  lastError: string;
  // Không có = lỗi trước khi ghi m, C mới, điểm sách chưa bị đổi
  progress?: RatingRecalculateProgress;
}
