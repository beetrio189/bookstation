import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { Public } from '../../decorators/public.decorator';
import { PublisherBooksPageQuery } from './dto/publisher-books-page.query';
import { PublishersQuery } from './dto/publishers.query';
import { PublishersService } from './publishers.service';

@Controller('publishers')
export class PublishersController {
  constructor(private readonly publishersService: PublishersService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=300')
  list(@Query() params: PublishersQuery) {
    return this.publishersService.list(params);
  }

  @Public()
  @Get(':slug')
  @Header('Cache-Control', 'no-cache')
  findBySlug(@Param('slug') slug: string) {
    return this.publishersService.findBySlug(slug);
  }

  @Public()
  @Get(':slug/books')
  @Header('Cache-Control', 'public, max-age=300')
  books(@Param('slug') slug: string, @Query() params: PublisherBooksPageQuery) {
    return this.publishersService.books(slug, params);
  }
}
