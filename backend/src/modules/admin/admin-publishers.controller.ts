import {
  Body,
  Controller,
  Delete,
  Get,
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
import { CreatePublisherDto } from './dto/create-publisher.dto';
import { SearchPageQuery } from '../../utils/dto/search-page.query';
import { RequiredNoteDto } from './dto/required-note.dto';
import { AdminPublishersService } from './admin-publishers.service';

@Roles(RoleCode.ADMIN)
@Controller('admin/publishers')
export class AdminPublishersController {
  constructor(private readonly publishersService: AdminPublishersService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreatePublisherDto) {
    return this.publishersService.create(user.id, dto);
  }

  @Get()
  @Roles(RoleCode.ADMIN, RoleCode.MODERATOR, RoleCode.SALES)
  list(@Query() query: SearchPageQuery) {
    return this.publishersService.list(query);
  }

  @Get(':id')
  @Roles(RoleCode.ADMIN, RoleCode.MODERATOR, RoleCode.SALES)
  findOne(@IdParam() id: string) {
    return this.publishersService.findOne(id);
  }

  @Get(':id/editors')
  listEditors(@IdParam() id: string) {
    return this.publishersService.listEditors(id);
  }

  @Post(':id/reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.resetPassword(user.id, id, dto.note);
  }

  @Post(':id/lock')
  @HttpCode(HttpStatus.OK)
  lock(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.lock(user.id, id, dto.note);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.remove(user.id, id, dto.note);
  }

  @Post(':id/unlock')
  @HttpCode(HttpStatus.OK)
  unlock(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.unlock(user.id, id, dto.note);
  }

  @Post(':id/suspend')
  @Roles(RoleCode.MODERATOR)
  @HttpCode(HttpStatus.OK)
  suspend(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.suspend(user.id, id, dto.note);
  }

  @Post(':id/unsuspend')
  @Roles(RoleCode.MODERATOR)
  @HttpCode(HttpStatus.OK)
  unsuspend(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.publishersService.unsuspend(user.id, id, dto.note);
  }
}
