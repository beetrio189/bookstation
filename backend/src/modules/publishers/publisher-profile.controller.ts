import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Put,
} from '@nestjs/common';
import { minutes, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { PublisherProfileDto } from './dto/publisher-profile.dto';
import { PublisherProfileService } from './publisher-profile.service';

@Roles(RoleCode.EDITOR)
@Controller('publisher/profile')
export class PublisherProfileController {
  constructor(
    private readonly publisherProfileService: PublisherProfileService,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  get(@CurrentUser() user: AuthUser) {
    return this.publisherProfileService.get(user.id);
  }

  @Put()
  update(@CurrentUser() user: AuthUser, @Body() dto: PublisherProfileDto) {
    return this.publisherProfileService.update(user.id, dto);
  }

  @Post('logo-upload')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 3 } })
  requestLogoUpload(@CurrentUser() user: AuthUser) {
    return this.publisherProfileService.requestLogoUpload(user.id);
  }

  @Post('banner-upload')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 3 } })
  requestBannerUpload(@CurrentUser() user: AuthUser) {
    return this.publisherProfileService.requestBannerUpload(user.id);
  }
}
