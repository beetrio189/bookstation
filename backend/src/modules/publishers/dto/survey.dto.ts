import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsEnum,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  normalizeText,
  NormalizeText,
} from '../../../decorators/normalize-text.decorator';
import { ActionNoteDto } from '../../admin/dto/action-note.dto';
import { ISO_DATETIME_WITH_ZONE } from '../../admin/dto/grant-subscription.dto';
import { SurveyQuestionType } from '../../surveys/entities/survey-question.entity';
import { TrimText } from './book-fields';

export class SurveyQuestionDto {
  @NormalizeText()
  @MaxLength(500, { message: 'Câu hỏi quá dài' })
  @IsNotEmpty({ message: 'Câu hỏi không được để trống' })
  @IsString({ message: 'Câu hỏi không hợp lệ' })
  question: string;

  @IsEnum(SurveyQuestionType, { message: 'Loại câu hỏi không hợp lệ' })
  questionType: SurveyQuestionType;

  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value)
      ? value.map((item: unknown) =>
          typeof item === 'string' ? normalizeText(item) : item,
        )
      : value,
  )
  @ArrayUnique(
    (option: unknown) =>
      typeof option === 'string' ? option.toLocaleLowerCase('vi') : option,
    { message: 'Các lựa chọn trong một câu không được trùng nhau' },
  )
  @MaxLength(200, { each: true, message: 'Lựa chọn quá dài' })
  @IsNotEmpty({ each: true, message: 'Lựa chọn không được để trống' })
  @IsString({ each: true, message: 'Lựa chọn không hợp lệ' })
  @ArrayMaxSize(10, { message: 'Mỗi câu có tối đa 10 lựa chọn' })
  @ArrayMinSize(2, { message: 'Mỗi câu cần ít nhất 2 lựa chọn' })
  @IsArray({ message: 'Lựa chọn không hợp lệ' })
  @ValidateIf(
    (dto: SurveyQuestionDto) =>
      dto.questionType === SurveyQuestionType.MULTIPLE_CHOICE,
  )
  options?: string[];
}

/** Sửa khảo sát: câu cũ gửi lại id, câu mới không có id */
export class UpdateSurveyQuestionDto extends SurveyQuestionDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  @IsUUID('all', { message: 'Câu hỏi không hợp lệ' })
  @IsOptional()
  id?: string;
}

// Phần chung của tạo và sửa khảo sát (trừ câu hỏi)
class SurveyFieldsDto extends ActionNoteDto {
  @NormalizeText()
  @MaxLength(255, { message: 'Tiêu đề quá dài' })
  @IsNotEmpty({ message: 'Tiêu đề không được để trống' })
  @IsString({ message: 'Tiêu đề không hợp lệ' })
  title: string;

  @TrimText()
  @MaxLength(2000, { message: 'Mô tả quá dài' })
  @IsString({ message: 'Mô tả không hợp lệ' })
  @IsOptional()
  description?: string;

  @IsISO8601({ strict: true }, { message: 'Thời điểm bắt đầu không hợp lệ' })
  @Matches(ISO_DATETIME_WITH_ZONE, {
    message: 'Thời điểm bắt đầu không hợp lệ',
  })
  @IsDefined({ message: 'Vui lòng nhập thời điểm bắt đầu' })
  startsAt: string;

  @IsISO8601({ strict: true }, { message: 'Thời điểm kết thúc không hợp lệ' })
  @Matches(ISO_DATETIME_WITH_ZONE, {
    message: 'Thời điểm kết thúc không hợp lệ',
  })
  @IsDefined({ message: 'Vui lòng nhập thời điểm kết thúc' })
  endsAt: string;
}

export class SurveyDto extends SurveyFieldsDto {
  @ValidateNested({ each: true })
  @Type(() => SurveyQuestionDto)
  @ArrayMaxSize(20, { message: 'Khảo sát có tối đa 20 câu hỏi' })
  @ArrayMinSize(1, { message: 'Khảo sát cần ít nhất 1 câu hỏi' })
  @IsArray({ message: 'Câu hỏi không hợp lệ' })
  questions: SurveyQuestionDto[];
}

export class UpdateSurveyDto extends SurveyFieldsDto {
  @ValidateNested({ each: true })
  @Type(() => UpdateSurveyQuestionDto)
  @ArrayUnique(
    (question: { id?: unknown } | null) => question?.id ?? Symbol(),
    { message: 'Câu hỏi bị trùng' },
  )
  @ArrayMaxSize(20, { message: 'Khảo sát có tối đa 20 câu hỏi' })
  @ArrayMinSize(1, { message: 'Khảo sát cần ít nhất 1 câu hỏi' })
  @IsArray({ message: 'Câu hỏi không hợp lệ' })
  questions: UpdateSurveyQuestionDto[];
}
