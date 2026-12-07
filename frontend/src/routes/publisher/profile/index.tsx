import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { actionButton } from "@/components/app-dialog";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { PublisherLogo } from "@/components/reader/publisher-logo";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { NOTE_MAX_LENGTH } from "@/lib/books";
import { imageUrl } from "@/lib/cloudinary";
import { normalizeGenreName as normalizeText } from "@/lib/genres";
import { ImageUploadError } from "@/lib/image-upload";
import { formatNumber } from "@/lib/plans";
import {
  BANNERS_MAX,
  bannerUrl,
  fetchPublisherProfile,
  PROFILE_ERROR_CODES,
  PUBLISHER_DESCRIPTION_MAX_LENGTH,
  PUBLISHER_NAME_MAX_LENGTH,
  savePublisherProfile,
  THEME_COLORS,
  uploadPublisherBanner,
  uploadPublisherLogo,
  type PublisherProfile,
} from "@/lib/publisher-page";
import { cn } from "@/lib/utils";
import { BannerCropDialog } from "./-banner-crop-dialog";

export const Route = createFileRoute("/publisher/profile/")({
  head: () => ({ meta: [{ title: "Trang nhà xuất bản | BookStation" }] }),
  component: PublisherProfilePage,
});

const SMALL_BUTTON =
  "flex h-10 items-center gap-2 rounded-[10px] border-2 px-4 text-base font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const ICON_BUTTON =
  "flex size-10 items-center justify-center rounded-[10px] border-2 border-foreground/20 hover:bg-foreground/5 disabled:cursor-not-allowed disabled:opacity-35";
const DEFAULT_BACKGROUND = "#F1EEE3";

function PublisherProfilePage() {
  // undefined: đang tải; null: lỗi
  const [profile, setProfile] = useState<PublisherProfile | null>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    fetchPublisherProfile()
      .then(setProfile)
      .catch(() => setProfile(null));
  }, [attempt]);

  if (profile === undefined) {
    return (
      <p className="mt-7 text-lg font-medium text-foreground/50">Đang tải...</p>
    );
  }

  if (profile === null) {
    return (
      <div className="mt-7 flex flex-col items-start gap-3">
        <p className="text-lg font-medium">Không tải được trang nhà xuất bản.</p>
        <Button
          type="button"
          className={actionButton("primary")}
          onClick={() => {
            setProfile(undefined);
            setAttempt((value) => value + 1);
          }}
        >
          Thử lại
        </Button>
      </div>
    );
  }

  return <ProfileForm initial={profile} />;
}

interface Values {
  name: string;
  description: string | null;
  logo: string | null;
  banners: string[];
  themeColor: string | null;
}

const valuesOf = (profile: PublisherProfile): Values => ({
  name: profile.name,
  description: profile.description ?? null,
  logo: profile.logoPublicId ?? null,
  banners: profile.banners,
  themeColor: profile.themeColor ?? null,
});

const isSame = (a: Values, b: Values) =>
  a.name === b.name &&
  a.description === b.description &&
  a.logo === b.logo &&
  a.themeColor === b.themeColor &&
  JSON.stringify(a.banners) === JSON.stringify(b.banners);

interface Errors {
  name?: string;
  logo?: string;
  banners?: string;
  form?: string;
}

/**
 * Figma "NXB / Trang NXB / Sửa" (+ "NXB bị đình chỉ", "Cắt banner"). PUT gửi đủ mọi
 * trường; chưa sửa gì thì khóa nút Lưu. Ảnh chọn xong là upload ngay (logo không cắt,
 * BE đệm trắng thành vuông; banner cắt theo khung 1920 × 700 trước khi upload).
 */
function ProfileForm({ initial }: { initial: PublisherProfile }) {
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description ?? "");
  const [logo, setLogo] = useState(initial.logoPublicId ?? null);
  const [banners, setBanners] = useState(initial.banners);
  const [themeColor, setThemeColor] = useState(initial.themeColor ?? null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isLogoUploading, setIsLogoUploading] = useState(false);
  const [isBannerUploading, setIsBannerUploading] = useState(false);
  // Ảnh vừa upload xem ngay bằng file trên máy, khỏi chờ CDN: public_id → object URL
  const [previews, setPreviews] = useState<Record<string, string>>({});
  // Ảnh gốc đang chờ cắt
  const [cropSrc, setCropSrc] = useState<string>();
  const logoInput = useRef<HTMLInputElement>(null);
  const bannerInput = useRef<HTMLInputElement>(null);

  const previewsRef = useRef(previews);
  previewsRef.current = previews;
  useEffect(
    () => () => Object.values(previewsRef.current).forEach(URL.revokeObjectURL),
    [],
  );

  const values: Values = {
    name: normalizeText(name),
    description: description.trim() || null,
    logo,
    banners,
    themeColor,
  };
  const isUnchanged = isSame(valuesOf(saved), values);
  const isBusy = isSaving || isLogoUploading || isBannerUploading;

  const remember = (publicId: string, file: File) =>
    setPreviews((prev) => ({ ...prev, [publicId]: URL.createObjectURL(file) }));

  const uploadError = (cause: unknown) => {
    if (cause instanceof ImageUploadError) {
      return cause.message;
    }
    if (!(cause instanceof ApiError)) {
      throw cause;
    }
    // ApiError (429, mất mạng…): api() đã hiện toast
    return undefined;
  };

  const pickLogo = async (file: File) => {
    setIsLogoUploading(true);
    setErrors((prev) => ({ ...prev, logo: undefined, form: undefined }));

    try {
      const publicId = await uploadPublisherLogo(file);
      remember(publicId, file);
      setLogo(publicId);
    } catch (cause) {
      setErrors((prev) => ({ ...prev, logo: uploadError(cause) }));
    } finally {
      setIsLogoUploading(false);
    }
  };

  const uploadBanner = async (file: File) => {
    setIsBannerUploading(true);
    setErrors((prev) => ({ ...prev, banners: undefined, form: undefined }));

    try {
      const publicId = await uploadPublisherBanner(file);
      remember(publicId, file);
      setBanners((list) => [...list, publicId]);
    } catch (cause) {
      setErrors((prev) => ({ ...prev, banners: uploadError(cause) }));
    } finally {
      setIsBannerUploading(false);
    }
  };

  const closeCrop = () => {
    if (cropSrc) URL.revokeObjectURL(cropSrc);
    setCropSrc(undefined);
  };

  const moveBanner = (index: number, step: number) =>
    setBanners((list) => {
      const copy = [...list];
      [copy[index], copy[index + step]] = [copy[index + step], copy[index]];
      return copy;
    });

  const reset = () => {
    setName(saved.name);
    setDescription(saved.description ?? "");
    setLogo(saved.logoPublicId ?? null);
    setBanners(saved.banners);
    setThemeColor(saved.themeColor ?? null);
    setNote("");
    setErrors({});
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!values.name) {
      setErrors({ name: "Tên nhà xuất bản không được để trống" });
      return;
    }

    const trimmedNote = note.trim();
    setIsSaving(true);

    try {
      const profile = await savePublisherProfile({
        name: values.name,
        banners,
        ...(values.description && { description: values.description }),
        ...(logo && { logoPublicId: logo }),
        ...(themeColor && { themeColor }),
        ...(trimmedNote && { note: trimmedNote }),
      });

      setSaved(profile);
      setName(profile.name);
      setDescription(profile.description ?? "");
      setNote("");
      setErrors({});
      toast.success("Đã lưu trang nhà xuất bản");
    } catch (cause) {
      if (!(cause instanceof ApiError)) {
        throw cause;
      }
      if (isSystemError(cause.status)) {
        return;
      }
      if (cause.code === PROFILE_ERROR_CODES.INVALID_LOGO) {
        setErrors({ logo: cause.message });
      } else if (cause.code === PROFILE_ERROR_CODES.INVALID_BANNER) {
        setErrors({ banners: cause.message });
      } else {
        setErrors({ form: cause.message });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const logoSrc = logo ? (previews[logo] ?? imageUrl(logo, "logoLarge")) : undefined;

  return (
    <>
      <div className="mt-5 flex flex-wrap items-end justify-between gap-4 sm:mt-7">
        <h1 className="text-[28px] font-bold sm:text-[32px]">
          Trang nhà xuất bản
        </h1>
        {saved.status === "active" && (
          <Link
            to="/publishers/$slug"
            params={{ slug: saved.slug }}
            target="_blank"
            className="flex items-center gap-1.5 pb-1 text-base font-semibold text-primary hover:underline"
          >
            Xem trang công khai
            <ExternalLink className="size-4.5" />
          </Link>
        )}
      </div>

      {saved.status === "suspended" && (
        <p className="mt-5 rounded-[10px] bg-[#fff4d6] px-4 py-3 text-[15px] font-semibold text-[#8a6100]">
          Nhà xuất bản đang bị đình chỉ nên trang này đang bị ẩn với độc giả.
          Bạn vẫn sửa được, độc giả sẽ thấy khi nhà xuất bản được mở lại.
        </p>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mt-6 flex flex-col gap-7 rounded-[20px] bg-white p-6 sm:mt-8 sm:p-8"
      >
        {/* Logo */}
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-lg/[1.3] font-bold">Logo</p>
            <p
              role={errors.logo ? "alert" : undefined}
              className={cn(
                "text-[15px] font-semibold",
                errors.logo ? "text-[#ff6d6d]" : "text-foreground/55",
              )}
            >
              {errors.logo ??
                "JPG, PNG hoặc WEBP · tối đa 10 MB. Ảnh được đệm nền trắng thành hình vuông."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <div className="flex size-30 items-center justify-center overflow-hidden rounded-2xl border border-foreground/15 bg-white">
              {isLogoUploading ? (
                <LoaderCircle className="size-7 animate-spin text-primary" />
              ) : logoSrc ? (
                <img src={logoSrc} alt="Logo" className="size-full object-contain" />
              ) : (
                <PublisherLogo
                  publisher={{ publisherName: values.name || saved.name }}
                  className="w-24"
                />
              )}
            </div>
            <input
              ref={logoInput}
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void pickLogo(file);
              }}
            />
            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => logoInput.current?.click()}
                className={cn(SMALL_BUTTON, "border-foreground hover:bg-foreground/5")}
              >
                {logo ? "Đổi logo" : "Tải logo lên"}
              </button>
              {logo && (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => setLogo(null)}
                  className={cn(
                    SMALL_BUTTON,
                    "border-[#ff6d6d] text-[#ff6d6d] hover:bg-[#ff6d6d]/8",
                  )}
                >
                  Gỡ logo
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <BoxedInput
            id={`${id}-name`}
            label="Tên nhà xuất bản"
            maxLength={PUBLISHER_NAME_MAX_LENGTH}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((prev) => ({ ...prev, name: undefined, form: undefined }));
            }}
            error={errors.name}
          />
          <p className="text-[15px] font-semibold text-foreground/55">
            Đổi tên thì đường dẫn trang đổi theo, link cũ sẽ không mở được.
          </p>
        </div>

        <div className="flex flex-col gap-1.5">
          <BoxedTextarea
            id={`${id}-description`}
            label="Giới thiệu (không bắt buộc)"
            placeholder="Lịch sử, thế mạnh, các tủ sách nổi bật..."
            rows={5}
            maxLength={PUBLISHER_DESCRIPTION_MAX_LENGTH}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
          <p className="text-right text-sm font-semibold text-foreground/55">
            {formatNumber(description.length)} /{" "}
            {formatNumber(PUBLISHER_DESCRIPTION_MAX_LENGTH)}
          </p>
        </div>

        {/* Banner */}
        <div className="flex flex-col gap-3">
          <div>
            <p className="text-lg/[1.3] font-bold">Banner (không bắt buộc)</p>
            <p
              role={errors.banners ? "alert" : undefined}
              className={cn(
                "text-[15px] font-semibold",
                errors.banners ? "text-[#ff6d6d]" : "text-foreground/55",
              )}
            >
              {errors.banners ??
                `Tối đa ${BANNERS_MAX} ảnh, khung 1920 × 700. Ảnh hiện trên trang theo thứ tự dưới đây.`}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {banners.map((publicId, index) => (
              <div key={publicId} className="flex flex-col items-center gap-2.5">
                <img
                  src={previews[publicId] ?? bannerUrl(publicId)}
                  alt={`Banner ${index + 1}`}
                  className="aspect-[1920/700] w-full rounded-xl bg-foreground/8 object-cover"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    aria-label="Đưa banner lên trước"
                    disabled={isBusy || index === 0}
                    onClick={() => moveBanner(index, -1)}
                    className={ICON_BUTTON}
                  >
                    <ArrowLeft className="size-4.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Đưa banner ra sau"
                    disabled={isBusy || index === banners.length - 1}
                    onClick={() => moveBanner(index, 1)}
                    className={ICON_BUTTON}
                  >
                    <ArrowRight className="size-4.5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Bỏ banner này"
                    disabled={isBusy}
                    onClick={() =>
                      setBanners((list) => list.filter((item) => item !== publicId))
                    }
                    className={cn(ICON_BUTTON, "border-[#ff6d6d]/40 text-[#ff6d6d]")}
                  >
                    <Trash2 className="size-4.5" />
                  </button>
                </div>
              </div>
            ))}
            {banners.length < BANNERS_MAX && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => bannerInput.current?.click()}
                className="flex aspect-[1920/700] w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-foreground/30 bg-[#f7f5ee] text-base font-semibold text-primary hover:bg-[#f1eee3] disabled:cursor-not-allowed"
              >
                {isBannerUploading ? (
                  <span className="flex items-center gap-2 text-foreground">
                    <LoaderCircle className="size-5 animate-spin text-primary" />
                    Đang xử lý…
                  </span>
                ) : (
                  <>
                    <span className="flex items-center gap-1.5">
                      <Plus className="size-4.5" strokeWidth={2.5} />
                      Thêm banner
                    </span>
                    <span className="text-sm text-foreground/55">
                      {banners.length} / {BANNERS_MAX}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
          <input
            ref={bannerInput}
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) setCropSrc(URL.createObjectURL(file));
            }}
          />
        </div>

        {/* Màu nền */}
        <fieldset className="flex flex-col gap-3">
          <legend className="contents">
            <span className="text-lg/[1.3] font-bold">Màu nền trang</span>
          </legend>
          <p className="-mt-3 text-[15px] font-semibold text-foreground/55">
            Tô cả trang công khai của nhà xuất bản; thẻ sách và khảo sát vẫn nền
            trắng.
          </p>
          <div className="flex flex-wrap gap-4">
            {[null, ...THEME_COLORS].map((color) => {
              const isChecked = themeColor === color;

              return (
                <label
                  key={color ?? "default"}
                  className="flex flex-col items-center gap-1.5 text-[13px] font-semibold text-foreground/55"
                >
                  <input
                    type="radio"
                    name={`${id}-theme`}
                    checked={isChecked}
                    onChange={() => setThemeColor(color)}
                    className="peer sr-only"
                  />
                  <span
                    title={color ?? "Mặc định"}
                    style={{ backgroundColor: color ?? DEFAULT_BACKGROUND }}
                    className={cn(
                      "size-12 cursor-pointer rounded-full border border-foreground/20 peer-focus-visible:ring-2 peer-focus-visible:ring-primary/50",
                      isChecked && "outline-3 outline-offset-2 outline-primary",
                    )}
                  />
                  {color === null ? "Mặc định" : <span className="sr-only">{color}</span>}
                </label>
              );
            })}
          </div>
        </fieldset>

        <BoxedTextarea
          id={`${id}-note`}
          label="Ghi chú (không bắt buộc)"
          placeholder="VD: Cập nhật banner sự kiện tháng 12"
          rows={2}
          maxLength={NOTE_MAX_LENGTH}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />

        {errors.form && (
          <p role="alert" className="text-base font-semibold text-[#ff6d6d]">
            {errors.form}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            disabled={isBusy || isUnchanged}
            onClick={reset}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={isBusy || isUnchanged}
            className={actionButton("primary")}
          >
            Lưu thay đổi
          </Button>
        </div>
      </form>

      {cropSrc && (
        <BannerCropDialog
          src={cropSrc}
          onClose={closeCrop}
          onCropped={(file) => {
            closeCrop();
            void uploadBanner(file);
          }}
        />
      )}
    </>
  );
}
