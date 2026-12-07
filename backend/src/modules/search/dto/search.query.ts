import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { NormalizeText } from '../../../decorators/normalize-text.decorator';

export class SearchQuery {
  @NormalizeText()
  @MaxLength(100, { message: 'Từ khóa quá dài' })
  @IsNotEmpty({ message: 'Vui lòng nhập từ khóa' })
  @IsString({ message: 'Từ khóa không hợp lệ' })
  q: string;
}
