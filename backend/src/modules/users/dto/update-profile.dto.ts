import { Transform } from 'class-transformer';
import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeText } from '../../../decorators/normalize-text.decorator';
import { AVATAR_PUBLIC_ID_PATTERN } from '../avatar.constants';

export class UpdateProfileDto {
  @NormalizeText()
  @MaxLength(100, { message: 'Tên hiển thị quá dài' })
  @IsNotEmpty({ message: 'Tên hiển thị không được để trống' })
  @IsString({ message: 'Tên hiển thị không hợp lệ' })
  name: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @MaxLength(500, { message: 'Giới thiệu quá dài' })
  @IsString({ message: 'Giới thiệu không hợp lệ' })
  @IsOptional()
  bio?: string | null;

  @Matches(AVATAR_PUBLIC_ID_PATTERN, {
    message: 'Ảnh đại diện không hợp lệ',
  })
  @IsString({ message: 'Ảnh đại diện không hợp lệ' })
  @IsOptional()
  avatarPublicId?: string | null;
}
