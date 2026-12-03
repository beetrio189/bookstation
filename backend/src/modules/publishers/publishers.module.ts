import { PublisherFeaturedController } from './publisher-featured.controller';
import { PublisherFeaturedService } from './publisher-featured.service';
import { Module } from '@nestjs/common';
import { CoverQueueModule } from '../cover/cover-queue.module';
import { MailQueueModule } from '../mail/mail-queue.module';
import { PublisherBooksController } from './publisher-books.controller';
import { PublisherBooksService } from './publisher-books.service';
import { PublisherEditorsController } from './publisher-editors.controller';
import { PublisherEditorsService } from './publisher-editors.service';
import { PublisherSubscriptionController } from './publisher-subscription.controller';
import { PublisherSubscriptionService } from './publisher-subscription.service';

// Khu /publisher/* (NXB và biên tập viên)
@Module({
  imports: [MailQueueModule, CoverQueueModule],
  controllers: [
    PublisherFeaturedController,
    PublisherSubscriptionController,
    PublisherEditorsController,
    PublisherBooksController,
  ],
  providers: [
    PublisherFeaturedService,
    PublisherSubscriptionService,
    PublisherEditorsService,
    PublisherBooksService,
  ],
})
export class PublishersModule {}
