import { Controller, Get, Header, Query } from '@nestjs/common';
import { minutes, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Public } from '../../decorators/public.decorator';
import { AuthUser } from '../../utils/types/auth-user';
import { UserReviewsQuery } from './dto/user-reviews.query';
import { UserReviewsService } from './user-reviews.service';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly userReviewsService: UserReviewsService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.usersService.getProfile(user.id);
  }

  @Public()
  @Get(':id')
  @Header('Cache-Control', 'no-cache')
  findReader(@IdParam() id: string) {
    return this.usersService.findReader(id);
  }

  @Public()
  @Get(':id/reviews')
  @Header('Cache-Control', 'no-cache')
  @Throttle({ default: { ttl: minutes(1), limit: 30 } })
  listReviews(@IdParam() id: string, @Query() params: UserReviewsQuery) {
    return this.userReviewsService.list(id, params);
  }
}
