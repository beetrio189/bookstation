import { Controller, Get, Header, Query } from '@nestjs/common';
import { Public } from '../../decorators/public.decorator';
import { BooksService } from './books.service';
import { NewestBooksQuery } from './dto/newest-books.query';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Public()
  @Get('newest')
  @Header('Cache-Control', 'public, max-age=300')
  newest(@Query() params: NewestBooksQuery) {
    return this.booksService.newest(params);
  }
}
