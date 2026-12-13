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
import { minutes } from '@nestjs/throttler';
import type { Request } from 'express';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Public } from '../../decorators/public.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { ThrottleByKey } from '../../decorators/throttle-by-key.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { BookReviewsService } from './book-reviews.service';
import { BookReviewDto } from './dto/book-review.dto';
import { BookReviewsQuery } from './dto/book-reviews.query';

@Controller('books/:bookId/reviews')
export class BookReviewsController {
  constructor(private readonly bookReviewsService: BookReviewsService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'no-cache')
  list(@IdParam('bookId') bookId: string, @Query() params: BookReviewsQuery) {
    return this.bookReviewsService.list(bookId, params);
  }

  @Roles(RoleCode.READER)
  @ThrottleByKey({
    name: 'book-review-create',
    ttl: minutes(1),
    limit: 5,
    getKey: (request: Request & { user?: AuthUser }) => request.user?.id,
  })
  @Post()
  @Header('Cache-Control', 'no-store')
  create(
    @CurrentUser() user: AuthUser,
    @IdParam('bookId') bookId: string,
    @Body() dto: BookReviewDto,
  ) {
    return this.bookReviewsService.create(user.id, bookId, dto);
  }

  @Roles(RoleCode.READER)
  @ThrottleByKey({
    name: 'book-review-update',
    ttl: minutes(1),
    limit: 5,
    getKey: (request: Request & { user?: AuthUser }) => request.user?.id,
  })
  @Put('me')
  @Header('Cache-Control', 'no-store')
  update(
    @CurrentUser() user: AuthUser,
    @IdParam('bookId') bookId: string,
    @Body() dto: BookReviewDto,
  ) {
    return this.bookReviewsService.update(user.id, bookId, dto);
  }

  @Roles(RoleCode.READER)
  @Delete('me')
  @Header('Cache-Control', 'no-store')
  remove(@CurrentUser() user: AuthUser, @IdParam('bookId') bookId: string) {
    return this.bookReviewsService.remove(user.id, bookId);
  }

  @Roles(RoleCode.READER)
  @Get('me')
  @Header('Cache-Control', 'private, no-store')
  findMine(@CurrentUser() user: AuthUser, @IdParam('bookId') bookId: string) {
    return this.bookReviewsService.findMine(user.id, bookId);
  }

  @Public()
  @Get(':id')
  @Header('Cache-Control', 'no-cache')
  findOne(@IdParam('bookId') bookId: string, @IdParam() id: string) {
    return this.bookReviewsService.findOne(bookId, id);
  }
}
