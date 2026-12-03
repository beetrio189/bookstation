import { NormalizeText } from '../../decorators/normalize-text.decorator';
import { IsString, MaxLength } from 'class-validator';
import { PageQuery } from './page.query';

export class SearchPageQuery extends PageQuery {
  @NormalizeText()
  @MaxLength(100, { message: 'Từ khóa quá dài' })
  @IsString({ message: 'Từ khóa không hợp lệ' })
  q: string = '';
}
