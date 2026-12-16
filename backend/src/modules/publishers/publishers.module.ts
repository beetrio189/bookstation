import { PublisherFeaturedController } from './publisher-featured.controller';
import { PublisherFeaturedService } from './publisher-featured.service';
import { Module } from '@nestjs/common';
import { CoverQueueModule } from '../cover/cover-queue.module';
import { SettingsModule } from '../settings/settings.module';
import { MailQueueModule } from '../mail/mail-queue.module';
import { PageViewsModule } from '../page-views/page-views.module';
import { PublisherBooksController } from './publisher-books.controller';
import { PublisherBooksService } from './publisher-books.service';
import { PublisherEditorsController } from './publisher-editors.controller';
import { PublisherEditorsService } from './publisher-editors.service';
import { PublisherProfileController } from './publisher-profile.controller';
import { PublisherProfileService } from './publisher-profile.service';
import { PublisherReportsController } from './publisher-reports.controller';
import { PublisherStatsController } from './publisher-stats.controller';
import { PublisherStatsService } from './publisher-stats.service';
import { PublisherReportsService } from './publisher-reports.service';
import { PublisherSubscriptionController } from './publisher-subscription.controller';
import { PublisherSubscriptionService } from './publisher-subscription.service';
import { PublisherSurveysController } from './publisher-surveys.controller';
import { PublisherSurveysService } from './publisher-surveys.service';
import { PublishersController } from './publishers.controller';
import { PublishersService } from './publishers.service';

// Khu /publisher/* (NXB và biên tập viên) + trang công khai /publishers
@Module({
  imports: [MailQueueModule, CoverQueueModule, PageViewsModule, SettingsModule],
  controllers: [
    PublisherFeaturedController,
    PublishersController,
    PublisherSubscriptionController,
    PublisherEditorsController,
    PublisherBooksController,
    PublisherSurveysController,
    PublisherProfileController,
    PublisherReportsController,
    PublisherStatsController,
  ],
  providers: [
    PublisherFeaturedService,
    PublisherSubscriptionService,
    PublisherEditorsService,
    PublisherBooksService,
    PublisherSurveysService,
    PublisherProfileService,
    PublishersService,
    PublisherReportsService,
    PublisherStatsService,
  ],
})
export class PublishersModule {}
