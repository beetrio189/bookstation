import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { minutes, Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Public } from '../../decorators/public.decorator';
import { ThrottleByKey } from '../../decorators/throttle-by-key.decorator';
import { AuthUser } from '../../utils/types/auth-user';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserReviewsQuery } from './dto/user-reviews.query';
import { UserProfileService } from './user-profile.service';
import { UserReviewsService } from './user-reviews.service';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly userReviewsService: UserReviewsService,
    private readonly userProfileService: UserProfileService,
  ) {}

  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.usersService.getProfile(user.id);
  }

  @Put('me')
  @Header('Cache-Control', 'no-store')
  @ThrottleByKey({
    name: 'profile-update',
    ttl: minutes(1),
    limit: 10,
    getKey: (request: Request & { user?: AuthUser }) => request.user?.id,
  })
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto) {
    return this.userProfileService.update(user.id, dto);
  }

  @ThrottleByKey({
    name: 'avatar-upload',
    ttl: minutes(1),
    limit: 3,
    getKey: (request: Request & { user?: AuthUser }) => request.user?.id,
  })
  @Post('me/avatar-upload')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  requestAvatarUpload(@CurrentUser() user: AuthUser) {
    return this.userProfileService.requestAvatarUpload(user.id);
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
