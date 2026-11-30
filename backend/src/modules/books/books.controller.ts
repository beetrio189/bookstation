import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { Public } from '../../decorators/public.decorator';
import { BooksService } from './books.service';
import { NewestBooksQuery } from './dto/newest-books.query';
import { TopRatedBooksQuery } from './dto/top-rated-books.query';

@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Public()
  @Get('newest')
  @Header('Cache-Control', 'public, max-age=300')
  newest(@Query() params: NewestBooksQuery) {
    return this.booksService.newest(params);
  }

  @Public()
  @Get('top-rated')
  @Header('Cache-Control', 'public, max-age=300')
  topRated(@Query() params: TopRatedBooksQuery) {
    return this.booksService.topRated(params);
  }

  @Public()
  @Get(':slug')
  @Header('Cache-Control', 'no-cache')
  findBySlug(@Param('slug') slug: string) {
    return this.booksService.findBySlug(slug);
  }
}
