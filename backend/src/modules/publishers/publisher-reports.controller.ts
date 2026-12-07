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
import { RequiredNoteDto } from '../admin/dto/required-note.dto';
import { ReportsPageQuery } from '../reports/dto/reports-page.query';
import { PublisherReportsService } from './publisher-reports.service';

@Roles(RoleCode.EDITOR)
@Controller('publisher/reports')
export class PublisherReportsController {
  constructor(private readonly reportsService: PublisherReportsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@CurrentUser() user: AuthUser, @Query() query: ReportsPageQuery) {
    return this.reportsService.list(user.id, query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findOne(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.reportsService.findOne(user.id, id);
  }

  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  resolve(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.reportsService.resolve(user.id, id, dto.note);
  }

  @Post(':id/dismiss')
  @HttpCode(HttpStatus.OK)
  dismiss(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.reportsService.dismiss(user.id, id, dto.note);
  }
}
