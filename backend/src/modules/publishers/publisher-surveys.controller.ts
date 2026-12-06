import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { minutes, Throttle } from '@nestjs/throttler';
import { CurrentUser } from '../../decorators/current-user.decorator';
import { IdParam } from '../../decorators/id-param.decorator';
import { Roles } from '../../decorators/roles.decorator';
import { RoleCode } from '../../utils/enums/role-code.enum';
import type { AuthUser } from '../../utils/types/auth-user';
import { ActionNoteDto } from '../admin/dto/action-note.dto';
import { ListPublisherSurveysQuery } from './dto/list-publisher-surveys.query';
import { QuestionResultsQuery } from './dto/question-results.query';
import { SurveyResponsesQuery } from './dto/survey-responses.query';
import { SurveyDto, UpdateSurveyDto } from './dto/survey.dto';
import { PublisherSurveysService } from './publisher-surveys.service';

@Roles(RoleCode.EDITOR)
@Controller('publisher/surveys')
export class PublisherSurveysController {
  constructor(
    private readonly publisherSurveysService: PublisherSurveysService,
  ) {}

  @Get()
  @Roles(RoleCode.PUBLISHER, RoleCode.EDITOR)
  @Header('Cache-Control', 'no-store')
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListPublisherSurveysQuery,
  ) {
    return this.publisherSurveysService.list(user, query);
  }

  @Get(':id')
  @Roles(RoleCode.PUBLISHER, RoleCode.EDITOR)
  @Header('Cache-Control', 'no-store')
  findOne(@CurrentUser() user: AuthUser, @IdParam() id: string) {
    return this.publisherSurveysService.findOne(user, id);
  }

  @Get(':id/answers')
  @Roles(RoleCode.PUBLISHER, RoleCode.EDITOR)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 120 } })
  responseAt(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Query() params: SurveyResponsesQuery,
  ) {
    return this.publisherSurveysService.responseAt(user, id, params);
  }

  @Get(':id/questions/:questionId/results')
  @Roles(RoleCode.PUBLISHER, RoleCode.EDITOR)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 120 } })
  questionResults(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @IdParam('questionId') questionId: string,
    @Query() params: QuestionResultsQuery,
  ) {
    return this.publisherSurveysService.questionResults(
      user,
      id,
      questionId,
      params,
    );
  }

  @Post()
  @Throttle({ default: { ttl: minutes(1), limit: 5 } })
  create(@CurrentUser() user: AuthUser, @Body() dto: SurveyDto) {
    return this.publisherSurveysService.create(user, dto);
  }

  @Put(':id')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: minutes(1), limit: 5 } })
  update(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: UpdateSurveyDto,
  ) {
    return this.publisherSurveysService.update(user, id, dto);
  }

  @Post(':id/hide')
  @HttpCode(HttpStatus.OK)
  hide(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: ActionNoteDto,
  ) {
    return this.publisherSurveysService.hide(user, id, dto.note);
  }

  @Post(':id/unhide')
  @HttpCode(HttpStatus.OK)
  unhide(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: ActionNoteDto,
  ) {
    return this.publisherSurveysService.unhide(user, id, dto.note);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthUser,
    @IdParam() id: string,
    @Body() dto: ActionNoteDto,
  ) {
    return this.publisherSurveysService.remove(user, id, dto.note);
  }
}
