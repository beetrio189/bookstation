import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsString,
  MaxLength,
} from 'class-validator';
import {
  BANNED_WORD_MAX_LENGTH,
  BANNED_WORDS_MAX,
} from '../banned-words.constants';
import { cleanText } from '../clean-text';

export class CreateBannedWordsDto {
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((word: unknown) =>
          typeof word === 'string' ? cleanText(word) : word,
        )
      : value,
  )
  @MaxLength(BANNED_WORD_MAX_LENGTH, { each: true, message: 'Từ quá dài' })
  @IsString({ each: true, message: 'Từ không hợp lệ' })
  @ArrayMaxSize(BANNED_WORDS_MAX, { message: 'Quá nhiều từ' })
  @ArrayMinSize(1, { message: 'Chưa có từ nào' })
  @IsArray({ message: 'Danh sách từ không hợp lệ' })
  words: string[];
}
