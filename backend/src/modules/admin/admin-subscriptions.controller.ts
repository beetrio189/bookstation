import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { PageQuery } from '../../utils/dto/page.query';
import type { AuthUser } from '../../utils/types/auth-user';
import { GrantSubscriptionDto } from './dto/grant-subscription.dto';
import { RequiredNoteDto } from './dto/required-note.dto';
import { UpdateSubscriptionDto } from './dto/update-subscription.dto';
import { AdminSubscriptionsService } from './admin-subscriptions.service';

@Roles(RoleCode.MODERATOR)
@Controller('admin')
export class AdminSubscriptionsController {
  constructor(
    private readonly subscriptionsService: AdminSubscriptionsService,
  ) {}

  @Post('publishers/:id/subscriptions')
  grant(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: GrantSubscriptionDto,
  ) {
    return this.subscriptionsService.grant(user.id, id, dto);
  }

  @Get('publishers/:id/subscriptions')
  @Header('Cache-Control', 'no-store')
  list(@IdParam() id: string, @Query() query: PageQuery) {
    return this.subscriptionsService.list(id, query);
  }

  @Put('subscriptions/:id')
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: UpdateSubscriptionDto,
  ) {
    return this.subscriptionsService.update(user.id, id, dto);
  }

  @Delete('subscriptions/:id')
  cancel(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.subscriptionsService.cancel(user.id, id, dto);
  }
}
