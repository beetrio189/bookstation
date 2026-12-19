export const MODERATION_QUEUE = 'moderation';

export enum ModerationJob {
  CHECK_REVIEW = 'check-review',
}

export interface ModerationCheckReviewJobData {
  reviewId: string;
}
