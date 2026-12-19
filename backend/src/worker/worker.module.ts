import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BULLMQ_ROOT_OPTIONS } from '../libs/bullmq.config';
import dataSource from '../libs/typeorm.config';
import { RefreshToken } from '../modules/auth/entities/refresh-token.entity';
import { OneTimeTokenService } from '../modules/auth/one-time-token.service';
import { RefreshTokenService } from '../modules/auth/refresh-token.service';
import { CoverQueueModule } from '../modules/cover/cover-queue.module';
import { MailQueueModule } from '../modules/mail/mail-queue.module';
import { MailModule } from '../modules/mail/mail.module';
import { RatingStatsRefreshService } from '../modules/stats/rating-stats-refresh.service';
import { StatsQueueModule } from '../modules/stats/stats-queue.module';
import { PageViewsFlushService } from '../modules/page-views/page-views-flush.service';
import { PageViewsQueueModule } from '../modules/page-views/page-views-queue.module';
import { MaintenanceQueueModule } from '../modules/maintenance/maintenance-queue.module';
import { ModerationQueueModule } from '../modules/moderation/moderation-queue.module';
import { ReviewModerationService } from '../modules/moderation/review-moderation.service';
import { RatingQueueModule } from '../modules/rating/rating-queue.module';
import { RatingScoresService } from '../modules/rating/rating-scores.service';
import { RedisModule } from '../modules/redis/redis.module';
import { Provider } from '../modules/users/entities/provider.entity';
import { User } from '../modules/users/entities/user.entity';
import { UsersService } from '../modules/users/users.service';
import { CoverProcessor } from './cover.processor';
import { MailProcessor } from './mail.processor';
import { MaintenanceProcessor } from './maintenance.processor';
import { ModerationProcessor } from './moderation.processor';
import { PageViewsProcessor } from './page-views.processor';
import { RatingProcessor } from './rating.processor';
import { StatsProcessor } from './stats.processor';
import { NewPasswordMailService } from '../modules/auth/new-password-mail.service';
import { PlanNoticeService } from '../modules/subscriptions/plan-notice.service';
import { SettingsModule } from '../modules/settings/settings.module';
import { SubscriptionExpiryReminderService } from '../modules/subscriptions/subscription-expiry-reminder.service';
import { SubscriptionSyncService } from '../modules/subscriptions/subscription-sync.service';
import { TokenMailService } from '../modules/auth/token-mail.service';

@Module({
  imports: [
    TypeOrmModule.forRoot({ ...dataSource.options, autoLoadEntities: true }),
    TypeOrmModule.forFeature([RefreshToken, User, Provider]),
    BullModule.forRoot(BULLMQ_ROOT_OPTIONS),
    RedisModule,
    MailModule,
    MailQueueModule,
    MaintenanceQueueModule,
    CoverQueueModule,
    RatingQueueModule,
    PageViewsQueueModule,
    StatsQueueModule,
    ModerationQueueModule,
    SettingsModule,
  ],
  providers: [
    MailProcessor,
    OneTimeTokenService,
    MaintenanceProcessor,
    CoverProcessor,
    RefreshTokenService,
    UsersService,
    PlanNoticeService,
    TokenMailService,
    NewPasswordMailService,
    RatingProcessor,
    RatingScoresService,
    SubscriptionSyncService,
    SubscriptionExpiryReminderService,
    PageViewsProcessor,
    PageViewsFlushService,
    StatsProcessor,
    RatingStatsRefreshService,
    ModerationProcessor,
    ReviewModerationService,
  ],
})
export class WorkerModule {}
