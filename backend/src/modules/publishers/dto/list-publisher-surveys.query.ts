import { IsEnum, IsOptional } from 'class-validator';
import { SearchPageQuery } from '../../../utils/dto/search-page.query';

export enum SurveyState {
  UPCOMING = 'upcoming',
  RUNNING = 'running',
  ENDED = 'ended',
}

export class ListPublisherSurveysQuery extends SearchPageQuery {
  @IsEnum(SurveyState, { message: 'Trạng thái không hợp lệ' })
  @IsOptional()
  state?: SurveyState;
}
