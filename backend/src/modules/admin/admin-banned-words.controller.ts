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
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { SearchPageQuery } from '../../utils/dto/search-page.query';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { BANNED_WORDS_FILE_MAX_BYTES } from '../banned-words/banned-words.constants';
import { BannedWordsService } from '../banned-words/banned-words.service';
import { CreateBannedWordsDto } from '../banned-words/dto/create-banned-words.dto';

@Roles(RoleCode.MODERATOR)
@Controller('admin/banned-words')
export class AdminBannedWordsController {
  constructor(private readonly bannedWordsService: BannedWordsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Query() query: SearchPageQuery) {
    return this.bannedWordsService.list(query);
  }

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: BANNED_WORDS_FILE_MAX_BYTES },
    }),
  )
  preview(@UploadedFile() file?: Express.Multer.File) {
    return this.bannedWordsService.preview(file?.buffer);
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateBannedWordsDto) {
    return this.bannedWordsService.create(user.id, dto);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.bannedWordsService.remove(user.id, id);
  }
}
