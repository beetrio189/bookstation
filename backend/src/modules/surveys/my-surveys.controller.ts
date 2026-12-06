import { Controller, Get, Header, Query } from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { MySurveysQuery } from './dto/my-surveys.query';
import { MySurveysService } from './my-surveys.service';

@Controller('users/me/surveys')
export class MySurveysController {
  constructor(private readonly mySurveysService: MySurveysService) {}

  @Roles(RoleCode.READER)
  @Get()
  @Header('Cache-Control', 'private, no-store')
  list(@CurrentUser() user: AuthUser, @Query() params: MySurveysQuery) {
    return this.mySurveysService.list(user.id, params);
  }
}
