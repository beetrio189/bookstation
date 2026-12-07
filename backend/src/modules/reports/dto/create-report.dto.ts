import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ReportTargetType } from '../../../utils/enums/report-target-type.enum';

export class CreateReportDto {
  @IsEnum(ReportTargetType, { message: 'Loại báo cáo không hợp lệ' })
  targetType: ReportTargetType;

  @IsUUID('all', { message: 'Đối tượng báo cáo không hợp lệ' })
  targetId: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MaxLength(1000, { message: 'Lý do quá dài' })
  @IsNotEmpty({ message: 'Vui lòng nhập lý do' })
  @IsString({ message: 'Lý do không hợp lệ' })
  description: string;
}
