import { Body, Controller, Get, Header, Put } from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import type { SettingsRole } from '../settings/settings.constants';
import { AdminSettingsService } from './admin-settings.service';
import {
  AccountSettingsDto,
  ModerationSettingsDto,
  SalesSettingsDto,
} from './dto/settings.dto';

@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settingsService: AdminSettingsService) {}

  @Roles(RoleCode.ADMIN, RoleCode.MODERATOR, RoleCode.SALES)
  @Get()
  @Header('Cache-Control', 'no-store')
  find(@CurrentUser() user: AuthUser) {
    return this.settingsService.find(user.role as SettingsRole);
  }

  @Roles(RoleCode.SALES)
  @Put('sales')
  updateSales(@CurrentUser() user: AuthUser, @Body() dto: SalesSettingsDto) {
    return this.settingsService.update(user.id, RoleCode.SALES, dto);
  }

  @Roles(RoleCode.MODERATOR)
  @Put('moderation')
  updateModeration(
    @CurrentUser() user: AuthUser,
    @Body() dto: ModerationSettingsDto,
  ) {
    return this.settingsService.update(user.id, RoleCode.MODERATOR, dto);
  }

  @Roles(RoleCode.ADMIN)
  @Put('accounts')
  updateAccounts(
    @CurrentUser() user: AuthUser,
    @Body() dto: AccountSettingsDto,
  ) {
    return this.settingsService.update(user.id, RoleCode.ADMIN, dto);
  }
}
