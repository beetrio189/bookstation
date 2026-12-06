import { api } from "@/lib/api";

// Khớp POST /api/publisher/books/cover-upload và /api/users/me/avatar-upload
interface ImageUploadSignature {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  allowedFormats: string;
  transformation: string;
}

export class ImageUploadError extends Error {}

/**
 * Xin chữ ký ở BE rồi upload thẳng file lên Cloudinary; trả public_id để gửi kèm khi lưu.
 * Lỗi lấy chữ ký (429, mất mạng…) là ApiError, api() đã hiện toast;
 * Cloudinary từ chối (quá 10 MB, không phải ảnh, sai định dạng) là ImageUploadError.
 */
export async function uploadImage(
  signPath: string,
  file: File,
): Promise<string> {
  const sig = await api<ImageUploadSignature>(signPath, {
    method: "POST",
    auth: true,
  });
  const form = new FormData();

  form.append("file", file);
  form.append("api_key", sig.apiKey);
  form.append("timestamp", String(sig.timestamp));
  form.append("signature", sig.signature);
  form.append("public_id", sig.publicId);
  form.append("allowed_formats", sig.allowedFormats);
  form.append("transformation", sig.transformation);

  let response: Response;

  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
      { method: "POST", body: form },
    );
  } catch {
    throw new ImageUploadError(
      "Không tải được ảnh lên, vui lòng kiểm tra mạng và thử lại",
    );
  }

  if (!response.ok) {
    throw new ImageUploadError(
      "Ảnh không hợp lệ hoặc quá 10 MB, hãy chọn ảnh khác",
    );
  }

  return sig.publicId;
}
