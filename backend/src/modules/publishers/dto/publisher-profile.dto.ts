import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { NormalizeText } from '../../../decorators/normalize-text.decorator';
import { ActionNoteDto } from '../../admin/dto/action-note.dto';
import {
  BANNER_PUBLIC_ID_PATTERN,
  LOGO_PUBLIC_ID_PATTERN,
} from '../../cover/cover.constants';
import { TrimText } from './book-fields';

// PUT /publisher/profile: gửi đủ trường; thiếu description/logo/themeColor = bỏ (null)
export class PublisherProfileDto extends ActionNoteDto {
  @NormalizeText()
  @MaxLength(255, { message: 'Tên nhà xuất bản quá dài' })
  @IsNotEmpty({ message: 'Tên nhà xuất bản không được để trống' })
  @IsString({ message: 'Tên nhà xuất bản không hợp lệ' })
  name: string;

  @TrimText()
  @MaxLength(5000, { message: 'Giới thiệu quá dài' })
  @IsString({ message: 'Giới thiệu không hợp lệ' })
  @IsOptional()
  description?: string | null;

  @Matches(LOGO_PUBLIC_ID_PATTERN, { message: 'Logo không hợp lệ' })
  @IsString({ message: 'Logo không hợp lệ' })
  @IsOptional()
  logoPublicId?: string | null;

  // Thứ tự trong mảng = thứ tự hiện
  @Matches(BANNER_PUBLIC_ID_PATTERN, {
    each: true,
    message: 'Banner không hợp lệ',
  })
  @IsString({ each: true, message: 'Banner không hợp lệ' })
  @ArrayUnique({ message: 'Banner bị trùng' })
  @ArrayMaxSize(5, { message: 'Tối đa 5 banner' })
  @IsArray({ message: 'Danh sách banner không hợp lệ' })
  banners: string[];

  // Bảng màu nhạt cho nền trang NXB; thiếu = nền mặc định
  @IsIn(
    [
      '#FDECEC',
      '#FFF1E0',
      '#FFF8DC',
      '#EAF7E8',
      '#E3F4F4',
      '#E6F0FB',
      '#EEEAFB',
      '#F3EEE7',
    ],
    { message: 'Màu nền không hợp lệ' },
  )
  @IsOptional()
  themeColor?: string | null;
}
