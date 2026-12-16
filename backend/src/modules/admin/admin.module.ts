import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { BookReview } from '../books/entities/book-review.entity';
import { GenresModule } from '../genres/genres.module';
import { MailQueueModule } from '../mail/mail-queue.module';
import { Editor } from '../publishers/entities/editor.entity';
import { Publisher } from '../publishers/entities/publisher.entity';
import { ViolationReport } from '../reports/entities/violation-report.entity';
import { Plan } from '../subscriptions/entities/plan.entity';
import { SystemLog } from '../system-logs/entities/system-log.entity';
import { Provider } from '../users/entities/provider.entity';
import { User } from '../users/entities/user.entity';
import { BannedWordsService } from '../banned-words/banned-words.service';
import { BannedWord } from '../banned-words/entities/banned-word.entity';
import { AdminBannedWordsController } from './admin-banned-words.controller';
import { AdminEditorsController } from './admin-editors.controller';
import { AdminEditorsService } from './admin-editors.service';
import { AdminGenresController } from './admin-genres.controller';
import { AdminPlansController } from './admin-plans.controller';
import { AdminPlansService } from './admin-plans.service';
import { AdminPublishersController } from './admin-publishers.controller';
import { AdminPublishersService } from './admin-publishers.service';
import { AdminReadersController } from './admin-readers.controller';
import { AdminReadersService } from './admin-readers.service';
import { AdminReportsController } from './admin-reports.controller';
import { AdminStatsController } from './admin-stats.controller';
import { AdminStatsService } from './admin-stats.service';
import { AdminReportsService } from './admin-reports.service';
import { AdminReviewsController } from './admin-reviews.controller';
import { AdminReviewsService } from './admin-reviews.service';
import { AdminSubscriptionsController } from './admin-subscriptions.controller';
import { SettingsModule } from '../settings/settings.module';
import { AdminSettingsController } from './admin-settings.controller';
import { AdminSettingsService } from './admin-settings.service';
import { AdminStaffController } from './admin-staff.controller';
import { AdminStaffService } from './admin-staff.service';
import { AdminSubscriptionsService } from './admin-subscriptions.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Provider,
      SystemLog,
      RefreshToken,
      Publisher,
      Editor,
      Plan,
      BookReview,
      ViolationReport,
      BannedWord,
    ]),
    MailQueueModule,
    GenresModule,
    SettingsModule,
  ],
  controllers: [
    AdminStaffController,
    AdminSettingsController,
    AdminPublishersController,
    AdminEditorsController,
    AdminPlansController,
    AdminGenresController,
    AdminSubscriptionsController,
    AdminReadersController,
    AdminReviewsController,
    AdminReportsController,
    AdminStatsController,
    AdminBannedWordsController,
  ],
  providers: [
    AdminStaffService,
    AdminSettingsService,
    AdminPublishersService,
    AdminEditorsService,
    AdminPlansService,
    AdminSubscriptionsService,
    AdminReadersService,
    AdminReviewsService,
    AdminReportsService,
    AdminStatsService,
    BannedWordsService,
  ],
})
export class AdminModule {}
