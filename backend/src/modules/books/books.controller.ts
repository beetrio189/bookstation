import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Public } from '../../decorators/public.decorator';
import { PageViewTargetType } from '../../utils/enums/page-view-target-type.enum';
import { AuthUser } from '../../utils/types/auth-user';
import { PageViewsService } from '../page-views/page-views.service';
import { BooksService } from './books.service';
import { NewestBooksQuery } from './dto/newest-books.query';
import { TopRatedBooksQuery } from './dto/top-rated-books.query';

@Controller('books')
export class BooksController {
  constructor(
    private readonly booksService: BooksService,
    private readonly pageViewsService: PageViewsService,
  ) {}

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
  async findBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser | undefined,
    @Req() request: Request,
  ) {
    const book = await this.booksService.findBySlug(slug);

    this.pageViewsService.record(
      PageViewTargetType.BOOKS,
      book.id,
      user,
      request,
    );

    return book;
  }
}
