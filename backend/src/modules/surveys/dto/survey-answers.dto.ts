import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDefined,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { TrimText } from '../../publishers/dto/book-fields';

export class SurveyAnswerDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID('all', { message: 'Câu hỏi không hợp lệ' })
  questionId: string;

  // Câu chọn: đúng chữ của lựa chọn; câu tự luận: nhiều dòng nên chỉ trim
  @TrimText()
  @MaxLength(2000, { message: 'Câu trả lời quá dài' })
  @IsNotEmpty({ message: 'Vui lòng trả lời mọi câu hỏi' })
  @IsString({ message: 'Câu trả lời không hợp lệ' })
  answer: string;
}

/** Gửi phiếu (và sửa phiếu): đủ mọi câu hỏi hiện tại, mỗi câu một lần */
export class SurveyAnswersDto {
  @IsBoolean({ message: 'Lựa chọn ẩn danh không hợp lệ' })
  @IsDefined({ message: 'Vui lòng chọn có ẩn danh hay không' })
  isAnonymous: boolean;

  @ValidateNested({ each: true })
  @Type(() => SurveyAnswerDto)
  @ArrayUnique(
    (item: { questionId?: unknown } | null) => item?.questionId ?? Symbol(),
    { message: 'Câu trả lời bị trùng câu hỏi' },
  )
  @ArrayMaxSize(20, { message: 'Khảo sát có tối đa 20 câu hỏi' })
  @ArrayMinSize(1, { message: 'Vui lòng trả lời mọi câu hỏi' })
  @IsArray({ message: 'Câu trả lời không hợp lệ' })
  answers: SurveyAnswerDto[];
}
