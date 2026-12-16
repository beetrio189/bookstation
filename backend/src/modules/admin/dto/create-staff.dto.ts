import { NormalizeText } from '../../../decorators/normalize-text.decorator';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { IsNormalizedEmail } from '../../../decorators/is-normalized-email.decorator';
import { RoleCode } from '../../../utils/enums/role-code.enum';
import { ActionNoteDto } from './action-note.dto';

export const STAFF_ROLES = [RoleCode.MODERATOR, RoleCode.SALES] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export class CreateAccountDto extends ActionNoteDto {
  @IsNormalizedEmail()
  email: string;

  @NormalizeText()
  @MaxLength(100, { message: 'Tên hiển thị quá dài' })
  @IsNotEmpty({ message: 'Tên hiển thị không được để trống' })
  @IsString({ message: 'Tên hiển thị không hợp lệ' })
  name: string;
}

export class CreateStaffDto extends CreateAccountDto {
  @IsIn(STAFF_ROLES, { message: 'Vai trò không hợp lệ' })
  role: StaffRole;
}
