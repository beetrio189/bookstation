import { CreateAccountDto } from '../../admin/dto/create-staff.dto';

// Giống tạo KDV: { email, name, note? }; worker tự sinh mật khẩu rồi gửi mail
export class CreateEditorDto extends CreateAccountDto {}
