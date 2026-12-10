import { Controller, Get, Header, Query } from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { BookReviewsQuery } from '../books/dto/book-reviews.query';
import { StatsRangeQuery } from '../stats/dto/stats-range.query';
import { PublisherStatsService } from './publisher-stats.service';

@Roles(RoleCode.PUBLISHER)
@Controller('publisher/stats')
export class PublisherStatsController {
  constructor(private readonly publisherStatsService: PublisherStatsService) {}

  @Get('overview')
  @Header('Cache-Control', 'no-store')
  overview(@CurrentUser() user: AuthUser) {
    return this.publisherStatsService.overview(user);
  }

  @Get('timeline')
  @Header('Cache-Control', 'no-store')
  timeline(@CurrentUser() user: AuthUser, @Query() params: StatsRangeQuery) {
    return this.publisherStatsService.timeline(user, params);
  }

  @Get('top-books')
  @Header('Cache-Control', 'no-store')
  topBooks(@CurrentUser() user: AuthUser, @Query() params: StatsRangeQuery) {
    return this.publisherStatsService.topBooks(user, params);
  }

  @Get('books/:id')
  @Header('Cache-Control', 'no-store')
  book(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.publisherStatsService.book(user, id);
  }

  @Get('books/:id/timeline')
  @Header('Cache-Control', 'no-store')
  bookTimeline(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Query() params: StatsRangeQuery,
  ) {
    return this.publisherStatsService.bookTimeline(user, id, params);
  }

  @Get('books/:id/reviews')
  @Header('Cache-Control', 'no-store')
  bookReviews(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Query() params: BookReviewsQuery,
  ) {
    return this.publisherStatsService.bookReviews(user, id, params);
  }
}
