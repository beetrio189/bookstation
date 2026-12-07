import { Controller, Get, Header, Query } from '@nestjs/common';
import { Public } from '../../decorators/public.decorator';
import { SearchQuery } from './dto/search.query';
import { SearchResultsQuery } from './dto/search-results.query';
import { SearchService } from './search.service';

@Controller('search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  suggest(@Query() params: SearchQuery) {
    return this.searchService.suggest(params);
  }

  @Public()
  @Get('books')
  @Header('Cache-Control', 'public, max-age=60')
  books(@Query() params: SearchResultsQuery) {
    return this.searchService.books(params);
  }

  @Public()
  @Get('publishers')
  @Header('Cache-Control', 'public, max-age=60')
  publishers(@Query() params: SearchResultsQuery) {
    return this.searchService.publishers(params);
  }
}
