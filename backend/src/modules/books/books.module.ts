import { Module } from '@nestjs/common';
import { BookReviewsController } from './book-reviews.controller';
import { BookReviewsService } from './book-reviews.service';
import { BooksController } from './books.controller';
import { BooksService } from './books.service';

@Module({
  controllers: [BooksController, BookReviewsController],
  providers: [BooksService, BookReviewsService],
})
export class BooksModule {}
