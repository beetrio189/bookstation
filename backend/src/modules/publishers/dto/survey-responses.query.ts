import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** Tab Cá nhân: offset = vị trí phiếu, từ 0 (phiếu gửi sớm nhất) */
export class SurveyResponsesQuery {
  @Type(() => Number)
  @IsInt({ message: 'Vị trí phiếu không hợp lệ' })
  @Min(0, { message: 'Vị trí phiếu không hợp lệ' })
  @Max(1_000_000_000, { message: 'Vị trí phiếu không hợp lệ' })
  offset: number = 0;
}
