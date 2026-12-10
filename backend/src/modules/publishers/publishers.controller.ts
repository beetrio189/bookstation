import { Controller, Get, Header, Param, Query, Req } from '@nestjs/common';
import { Request } from 'express';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Public } from '../../decorators/public.decorator';
import { PublisherBooksPageQuery } from './dto/publisher-books-page.query';
import { PublishersQuery } from './dto/publishers.query';
import { PageViewTargetType } from '../../utils/enums/page-view-target-type.enum';
import { AuthUser } from '../../utils/types/auth-user';
import { PageViewsService } from '../page-views/page-views.service';
import { PublishersService } from './publishers.service';

@Controller('publishers')
export class PublishersController {
  constructor(
    private readonly publishersService: PublishersService,
    private readonly pageViewsService: PageViewsService,
  ) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  list(@Query() params: PublishersQuery) {
    return this.publishersService.list(params);
  }

  @Public()
  @Get(':slug')
  @Header('Cache-Control', 'no-cache')
  async findBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthUser | undefined,
    @Req() request: Request,
  ) {
    const publisher = await this.publishersService.findBySlug(slug);

    this.pageViewsService.record(
      PageViewTargetType.PUBLISHERS,
      publisher.id,
      user,
      request,
    );

    return publisher;
  }

  @Public()
  @Get(':slug/books')
  @Header('Cache-Control', 'public, max-age=300')
  books(@Param('slug') slug: string, @Query() params: PublisherBooksPageQuery) {
    return this.publishersService.books(slug, params);
  }
}
