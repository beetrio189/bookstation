import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { ActionNoteDto } from './dto/action-note.dto';
import { AdminStaffService } from './admin-staff.service';
import { CreateStaffDto } from './dto/create-staff.dto';

@Controller('admin/staff')
export class AdminStaffController {
  constructor(private readonly staffService: AdminStaffService) {}

  @Roles(RoleCode.ADMIN)
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateStaffDto) {
    return this.staffService.create(user.id, dto);
  }

  @Roles(RoleCode.ADMIN, RoleCode.MODERATOR, RoleCode.SALES)
  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.staffService.list(user.role);
  }

  @Roles(RoleCode.ADMIN)
  @Get(':id')
  findOne(@IdParam() id: string) {
    return this.staffService.findOne(id);
  }

  @Roles(RoleCode.ADMIN)
  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: ActionNoteDto,
  ) {
    return this.staffService.remove(user.id, id, dto.note);
  }

  @Roles(RoleCode.ADMIN)
  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: ActionNoteDto,
  ) {
    return this.staffService.resetPassword(user.id, id, dto.note);
  }
}
