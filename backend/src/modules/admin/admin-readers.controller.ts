import {
  Body,
  Controller,
  Delete,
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
import { AdminReadersService } from './admin-readers.service';
import { ReadersQuery } from './dto/readers.query';
import { RequiredNoteDto } from './dto/required-note.dto';

@Roles(RoleCode.ADMIN, RoleCode.MODERATOR)
@Controller('admin/readers')
export class AdminReadersController {
  constructor(private readonly readersService: AdminReadersService) {}

  @Get()
  list(@Query() query: ReadersQuery) {
    return this.readersService.list(query);
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  findOne(@IdParam() id: string) {
    return this.readersService.findOne(id);
  }

  @Post(':id/lock')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.OK)
  lock(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.readersService.lock(user.id, id, dto.note);
  }

  @Post(':id/unlock')
  @Roles(RoleCode.ADMIN)
  @HttpCode(HttpStatus.OK)
  unlock(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.readersService.unlock(user.id, id, dto.note);
  }

  @Delete(':id')
  @Roles(RoleCode.ADMIN)
  remove(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: RequiredNoteDto,
  ) {
    return this.readersService.remove(user.id, id, dto.note);
  }
}
