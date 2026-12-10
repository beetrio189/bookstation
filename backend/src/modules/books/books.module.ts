import { Module } from '@nestjs/common';
import { PageViewsModule } from '../page-views/page-views.module';
import { BookReviewsController } from './book-reviews.controller';
import { BookReviewsService } from './book-reviews.service';
import { BooksController } from './books.controller';
import { BooksService } from './books.service';

@Module({
  imports: [PageViewsModule],
  controllers: [BooksController, BookReviewsController],
  providers: [BooksService, BookReviewsService],
})
export class BooksModule {}
