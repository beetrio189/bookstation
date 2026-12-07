import { IsEnum, IsOptional } from 'class-validator';
import { SearchPageQuery } from '../../../utils/dto/search-page.query';
import { UserStatus } from '../../../utils/enums/user-status.enum';

// GET /admin/readers: tìm theo tên (q), lọc trạng thái tài khoản (bỏ trống = tất cả)
export class ReadersQuery extends SearchPageQuery {
  @IsOptional()
  @IsEnum(UserStatus, { message: 'Trạng thái không hợp lệ' })
  status?: UserStatus;
}
