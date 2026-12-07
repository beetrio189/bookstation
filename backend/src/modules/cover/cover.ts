import { v2 as cloudinary } from 'cloudinary';
import { env } from '../../config';

cloudinary.config({
  cloud_name: env.cloudinaryCloudName,
  api_key: env.cloudinaryApiKey,
  api_secret: env.cloudinaryApiSecret,
  secure: true,
});

const ALLOWED_FORMATS = 'jpg,png,webp';
const COVER_TRANSFORMATION = 'c_limit,w_1200,h_1800';
// Cắt vuông ở giữa
const AVATAR_TRANSFORMATION = 'c_fill,w_640,h_640';
// Giữ nguyên cả logo, thu vào khung vuông, phần thiếu trong suốt (lưu PNG để giữ nền trong suốt)
const LOGO_TRANSFORMATION = 'c_pad,b_transparent,w_640,h_640,f_png';
// Khung banner cố định 1920×700, phần thừa cắt đều hai phía (FE đã cho cắt trước)
const BANNER_TRANSFORMATION = 'c_fill,w_1920,h_700';

export interface ImageUploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  allowedFormats: string;
  transformation: string;
}

/** FE gửi đúng y các tham số này cùng file lên Cloudinary; đổi một tham số là sai chữ ký */
const signUpload = (
  publicId: string,
  transformation: string,
): ImageUploadSignature => {
  const timestamp = Math.round(Date.now() / 1000);
  const signature = cloudinary.utils.api_sign_request(
    {
      public_id: publicId,
      timestamp,
      allowed_formats: ALLOWED_FORMATS,
      transformation,
    },
    env.cloudinaryApiSecret,
  );

  return {
    cloudName: env.cloudinaryCloudName,
    apiKey: env.cloudinaryApiKey,
    timestamp,
    signature,
    publicId,
    allowedFormats: ALLOWED_FORMATS,
    transformation,
  };
};

export const signCoverUpload = (publicId: string): ImageUploadSignature =>
  signUpload(publicId, COVER_TRANSFORMATION);

export const signAvatarUpload = (publicId: string): ImageUploadSignature =>
  signUpload(publicId, AVATAR_TRANSFORMATION);

export const signLogoUpload = (publicId: string): ImageUploadSignature =>
  signUpload(publicId, LOGO_TRANSFORMATION);

export const signBannerUpload = (publicId: string): ImageUploadSignature =>
  signUpload(publicId, BANNER_TRANSFORMATION);

/** Ảnh không còn (đã xóa, chưa từng upload) Cloudinary trả "not found": coi như xong */
export const destroyCover = async (publicId: string): Promise<void> => {
  const result = (await cloudinary.uploader.destroy(publicId, {
    invalidate: true,
  })) as { result?: string };

  if (result.result !== 'ok' && result.result !== 'not found') {
    throw new Error(`Cloudinary destroy ${publicId}: ${result.result}`);
  }
};
