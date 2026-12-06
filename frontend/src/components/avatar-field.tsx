import { LoaderCircle, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { ApiError } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import { ImageUploadError } from "@/lib/image-upload";
import { uploadAvatar } from "@/lib/me";
import { cn } from "@/lib/utils";

const SMALL_BUTTON =
  "flex h-10 items-center gap-2 rounded-[10px] border-2 px-4 text-base font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

/**
 * Ô ảnh đại diện (component Figma "Ô ảnh đại diện": Trống / Đang xử lý / Có ảnh / Lỗi).
 * Chọn file là tải ngay lên Cloudinary; đổi hay gỡ ảnh chỉ có hiệu lực khi bấm Lưu.
 */
export function AvatarField({
  value,
  onChange,
  onBusyChange,
  error,
}: {
  // public_id đang dùng (null = không có ảnh)
  value: string | null;
  onChange: (publicId: string | null) => void;
  onBusyChange: (busy: boolean) => void;
  // Lỗi từ BE khi lưu (vé ảnh hết hạn…)
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string>();
  // Ảnh vừa chọn xem ngay bằng file trên máy, khỏi chờ CDN
  const [preview, setPreview] = useState<{ publicId: string; url: string }>();

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview]);

  const pick = async (file: File) => {
    setIsUploading(true);
    onBusyChange(true);
    setUploadError(undefined);

    try {
      const publicId = await uploadAvatar(file);

      setPreview({ publicId, url: URL.createObjectURL(file) });
      onChange(publicId);
    } catch (cause) {
      if (cause instanceof ImageUploadError) {
        setUploadError(cause.message);
      } else if (!(cause instanceof ApiError)) {
        throw cause;
      }
      // ApiError (429, mất mạng…): api() đã hiện toast
    } finally {
      setIsUploading(false);
      onBusyChange(false);
    }
  };

  const src =
    value && preview?.publicId === value
      ? preview.url
      : imageUrl(value ?? undefined, "logoLarge");
  const shownError = uploadError ?? error;

  return (
    <div className="flex flex-col gap-4 rounded-[20px] bg-white p-5 max-lg:items-center sm:p-8 lg:w-74 lg:shrink-0 lg:self-start">
      <div>
        <p className="text-lg/[1.3] font-bold">Ảnh đại diện</p>
        <p className="text-[15px] font-medium text-foreground/55">
          Không bắt buộc
        </p>
      </div>

      <div className="flex flex-col items-center gap-4">
        {isUploading ? (
          <span
            role="status"
            aria-label="Đang xử lý ảnh"
            className="flex size-40 items-center justify-center rounded-full bg-[#e2dccb]"
          >
            <LoaderCircle className="size-9 animate-spin text-primary" />
          </span>
        ) : (
          <Avatar src={src} size={160} />
        )}

        <input
          ref={inputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) {
              void pick(file);
            }
          }}
        />

        <div className="flex gap-2.5">
          <button
            type="button"
            disabled={isUploading}
            onClick={() => inputRef.current?.click()}
            className={cn(
              SMALL_BUTTON,
              "border-foreground hover:bg-foreground/5",
            )}
          >
            {value ? (
              "Đổi ảnh"
            ) : (
              <>
                <Upload className="size-4.5" strokeWidth={2.5} />
                Tải ảnh lên
              </>
            )}
          </button>
          {value && (
            <button
              type="button"
              disabled={isUploading}
              onClick={() => {
                setUploadError(undefined);
                onChange(null);
              }}
              className={cn(
                SMALL_BUTTON,
                "border-[#ff6d6d] text-[#ff6d6d] hover:bg-[#ff6d6d]/8",
              )}
            >
              Gỡ ảnh
            </button>
          )}
        </div>

        <p
          role={shownError ? "alert" : undefined}
          className={cn(
            "max-w-58 text-center text-sm font-semibold",
            shownError ? "text-[#ff6d6d]" : "text-foreground/55",
          )}
        >
          {shownError ??
            "JPG, PNG hoặc WEBP · tối đa 10 MB. Ảnh được cắt vuông ở giữa."}
        </p>
      </div>
    </div>
  );
}
