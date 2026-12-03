import { Controller, Get, Header, Query } from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { PageQuery } from '../../utils/dto/page.query';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { PublisherSubscriptionService } from './publisher-subscription.service';

@Roles(RoleCode.PUBLISHER, RoleCode.EDITOR)
@Controller('publisher')
export class PublisherSubscriptionController {
  constructor(
    private readonly publisherSubscriptionService: PublisherSubscriptionService,
  ) {}

  @Get('subscription')
  @Header('Cache-Control', 'no-store')
  getCurrent(@CurrentUser() user: AuthUser) {
    return this.publisherSubscriptionService.getCurrent(user.id);
  }

  @Get('subscription-history')
  @Roles(RoleCode.PUBLISHER)
  @Header('Cache-Control', 'no-store')
  history(@CurrentUser() user: AuthUser, @Query() query: PageQuery) {
    return this.publisherSubscriptionService.history(user.id, query);
  }
}
