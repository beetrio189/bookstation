import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { AdminReportsService } from './admin-reports.service';
import { AdminReportsQuery } from './dto/admin-reports.query';
import { RequiredNoteDto } from './dto/required-note.dto';

@Roles(RoleCode.ADMIN, RoleCode.MODERATOR)
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly reportsService: AdminReportsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: AuthUser, @Query() query: AdminReportsQuery) {
    return this.reportsService.list(user, query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findOne(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.reportsService.findOne(user, id);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.reportsService.resolve(user, id, dto.note);
  }

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  dismiss(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.reportsService.dismiss(user, id, dto.note);
  }
}
