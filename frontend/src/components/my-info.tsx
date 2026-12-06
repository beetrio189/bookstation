import { useEffect, useId, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { actionButton } from "@/components/app-dialog";
import { AvatarField } from "@/components/avatar-field";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { normalizeGenreName as normalizeText } from "@/lib/genres";
import {
  BIO_MAX_LENGTH,
  fetchMe,
  INVALID_AVATAR_CODE,
  type Me,
  NAME_MAX_LENGTH,
  notifyMeChanged,
  ROLE_NAMES,
  updateMe,
} from "@/lib/me";

// Trang "Thông tin của tôi" (Figma cùng tên), dùng chung cho mọi role; khung do layout từng khu lo
export function MyInfo() {
  const [attempt, setAttempt] = useState(0);
  // undefined: đang tải; null: tải lỗi
  const [me, setMe] = useState<Me | null>();

  useEffect(() => {
    let isCurrent = true;

    fetchMe()
      .then((data) => {
        if (isCurrent) setMe(data);
      })
      .catch(() => {
        if (isCurrent) setMe(null);
      });

    return () => {
      isCurrent = false;
    };
  }, [attempt]);

  if (me === undefined) {
    return (
      <p className="text-lg font-medium text-foreground/50">Đang tải...</p>
    );
  }

  if (me === null) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p className="text-base font-medium text-foreground/60 md:text-lg">
          Không tải được thông tin.
        </p>
        <Button
          type="button"
          onClick={() => {
            setMe(undefined);
            setAttempt((value) => value + 1);
          }}
          className="h-11 rounded-[10px] px-10 text-base font-bold"
        >
          Thử lại
        </Button>
      </div>
    );
  }

  return <MyInfoForm me={me} onSaved={setMe} />;
}

interface Errors {
  name?: string;
  avatar?: string;
  form?: string;
}

function MyInfoForm({ me, onSaved }: { me: Me; onSaved: (me: Me) => void }) {
  const id = useId();
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio ?? "");
  const [avatar, setAvatar] = useState(me.avatarPublicId ?? null);
  const [isUploading, setIsUploading] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  // Tăng lên để dựng lại ô ảnh (xóa lỗi và ảnh xem trước) khi bấm Hủy
  const [resetCount, setResetCount] = useState(0);

  const values = {
    name: normalizeText(name),
    bio: bio.trim() || null,
    avatarPublicId: avatar,
  };
  const isChanged =
    values.name !== me.name ||
    values.bio !== (me.bio ?? null) ||
    values.avatarPublicId !== (me.avatarPublicId ?? null);

  const reset = () => {
    setName(me.name);
    setBio(me.bio ?? "");
    setAvatar(me.avatarPublicId ?? null);
    setErrors({});
    setResetCount((value) => value + 1);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!values.name) {
      setErrors({ name: "Tên hiển thị không được để trống" });
      return;
    }

    setIsPending(true);
    setErrors({});

    try {
      const saved = await updateMe(values);

      setName(saved.name);
      setBio(saved.bio ?? "");
      setAvatar(saved.avatarPublicId ?? null);
      onSaved(saved);
      notifyMeChanged(saved);
      toast.success("Đã lưu thông tin");
    } catch (cause) {
      if (!(cause instanceof ApiError)) {
        throw cause;
      }

      if (cause.code === INVALID_AVATAR_CODE) {
        setErrors({ avatar: cause.message });
      } else if (!isSystemError(cause.status)) {
        setErrors({ form: cause.message });
      }
      // Lỗi hệ thống: api() đã hiện toast
    } finally {
      setIsPending(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-col gap-4 lg:flex-row lg:gap-9"
    >
      <AvatarField
        key={resetCount}
        value={avatar}
        onChange={(publicId) => {
          setAvatar(publicId);
          setErrors((prev) => ({ ...prev, avatar: undefined }));
        }}
        onBusyChange={setIsUploading}
        error={errors.avatar}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-5 rounded-[20px] bg-white p-4 sm:p-8">
        <BoxedInput
          id={`${id}-name`}
          label="Tên hiển thị"
          placeholder="Tên của bạn"
          maxLength={NAME_MAX_LENGTH}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((prev) => ({ ...prev, name: undefined }));
          }}
          error={errors.name}
        />
        <div className="flex flex-col gap-1.5">
          <BoxedTextarea
            id={`${id}-bio`}
            label="Giới thiệu (không bắt buộc)"
            placeholder="Vài dòng về bạn"
            rows={5}
            maxLength={BIO_MAX_LENGTH}
            value={bio}
            onChange={(event) => setBio(event.target.value)}
          />
          <p className="text-right text-sm font-semibold text-foreground/55">
            {bio.length} / {BIO_MAX_LENGTH}
          </p>
        </div>

        <dl className="flex flex-col gap-5">
          <div>
            <dt className="text-[15px] font-medium text-foreground/55">
              Email nhận thông báo
            </dt>
            <dd className="text-lg font-semibold break-all">
              {me.notificationEmail}
            </dd>
          </div>
          <div>
            <dt className="text-[15px] font-medium text-foreground/55">
              Vai trò
            </dt>
            <dd className="text-lg font-semibold">{ROLE_NAMES[me.role]}</dd>
          </div>
        </dl>

        {errors.form && (
          <p role="alert" className="text-base font-semibold text-[#ff6d6d]">
            {errors.form}
          </p>
        )}

        <div className="flex justify-end gap-3">
          <Button
            type="button"
            disabled={isPending || isUploading}
            onClick={reset}
            className={`${actionButton("secondary")} max-sm:flex-1`}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={!isChanged || isPending || isUploading}
            className={`${actionButton("primary")} max-sm:flex-1`}
          >
            Lưu
          </Button>
        </div>
      </div>
    </form>
  );
}
