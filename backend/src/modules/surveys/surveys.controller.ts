import {
  Body,
  Controller,
  Get,
  Header,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { minutes, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Public } from '../../decorators/public.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { OpenSurveysQuery } from './dto/open-surveys.query';
import { SurveyAnswersDto } from './dto/survey-answers.dto';
import { SurveysService } from './surveys.service';

@Controller('surveys')
export class SurveysController {
  constructor(private readonly surveysService: SurveysService) {}

  @Public()
  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  listOpen(@Query() params: OpenSurveysQuery) {
    return this.surveysService.listOpen(params);
  }

  @Public()
  @Get(':id')
  @Header('Cache-Control', 'no-cache')
  findOne(@IdParam() id: string) {
    return this.surveysService.findOne(id);
  }

  @Roles(RoleCode.READER)
  @Get(':id/answers/me')
  @Header('Cache-Control', 'private, no-store')
  findMine(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.surveysService.findMine(user.id, id);
  }

  @Roles(RoleCode.READER)
  @Post(':id/answers')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 5 } })
  create(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: SurveyAnswersDto,
  ) {
    return this.surveysService.create(user.id, id, dto);
  }

  @Roles(RoleCode.READER)
  @Put(':id/answers/me')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 5 } })
  update(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: SurveyAnswersDto,
  ) {
    return this.surveysService.update(user.id, id, dto);
  }
}
