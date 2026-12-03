import { useState, type FormEvent } from "react";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { api, ApiError, isSystemError } from "@/lib/api";
import {
  START_GRACE_MS,
  SUBSCRIPTION_ERROR_CODES,
  subscriptionTitle,
  toVietnamInputs,
  toVietnamIso,
  type SubscriptionItem,
} from "@/lib/subscriptions";

const NOT_FOUND_STATUS = 404;
const NOTE_MAX_LENGTH = 1000;

interface Values {
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  note: string;
}

type Errors = Partial<Record<"start" | "end" | "note" | "form", string>>;

const toValues = (item: SubscriptionItem): Values => {
  const start = toVietnamInputs(item.periodStartsAt);
  const end = toVietnamInputs(item.periodEndsAt);

  return {
    startDate: start.date,
    startTime: start.time,
    endDate: end.date,
    endTime: end.time,
    note: "",
  };
};

function validate(values: Values, canEditStart: boolean): Errors {
  const now = Date.now();
  const startsAt = new Date(toVietnamIso(values.startDate, values.startTime));
  const endsAt = new Date(toVietnamIso(values.endDate, values.endTime));
  const missingStart = !values.startDate || !values.startTime;
  const missingEnd = !values.endDate || !values.endTime;
  const errors: Errors = {
    start: !canEditStart
      ? undefined
      : missingStart
        ? "Vui lòng nhập ngày giờ bắt đầu"
        : startsAt.getTime() < now - START_GRACE_MS
          ? "Thời điểm bắt đầu không được ở quá khứ"
          : undefined,
    end: missingEnd
      ? "Vui lòng nhập ngày giờ kết thúc"
      : endsAt.getTime() < now - START_GRACE_MS
        ? "Thời điểm kết thúc không được ở quá khứ"
        : !missingStart && endsAt <= startsAt
          ? "Thời điểm kết thúc phải sau thời điểm bắt đầu"
          : undefined,
    note: values.note.trim() ? undefined : "Vui lòng nhập ghi chú",
  };

  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message),
  ) as Errors;
}

const ErrorLine = ({ message }: { message: string }) => (
  <p role="alert" className="text-[15px] font-semibold text-[#ff6d6d]">
    {message}
  </p>
);

/**
 * Theo Figma "NXB / Sửa thời gian gói (hộp thoại)" và "(gói đang chạy)".
 * Gói đã hẹn: sửa cả hai mốc. Gói đang chạy: ô bắt đầu bị khóa, chỉ sửa kết thúc.
 * PUT luôn gửi đủ hai mốc; chưa đổi gì thì nút Lưu bị khóa.
 */
export function EditSubscriptionDialog({
  item,
  onClose,
  onSaved,
  onGone,
}: {
  item: SubscriptionItem;
  onClose: () => void;
  onSaved: (message: string) => void;
  onGone: () => void;
}) {
  const canEditStart = item.status === "scheduled";
  const initial = toValues(item);
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [isPending, setIsPending] = useState(false);

  const set =
    (field: keyof Values, group: keyof Errors) =>
    (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [field]: event.target.value }));
      setErrors((current) => ({
        ...current,
        [group]: undefined,
        form: undefined,
      }));
    };

  const hasChanges = (
    ["startDate", "startTime", "endDate", "endTime"] as const
  ).some((field) => values[field] !== initial[field]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(values, canEditStart);

    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    setIsPending(true);
    setErrors({});

    try {
      await api(`/admin/subscriptions/${item.id}`, {
        method: "PUT",
        auth: true,
        body: {
          startsAt: toVietnamIso(values.startDate, values.startTime),
          endsAt: toVietnamIso(values.endDate, values.endTime),
          note: values.note.trim(),
        },
      });
      onSaved(`Đã sửa thời gian gói ${subscriptionTitle(item)}`);
    } catch (error) {
      // Lỗi hệ thống đã có toast (api.ts)
      if (!(error instanceof ApiError) || isSystemError(error.status)) {
        return;
      }

      if (error.code === SUBSCRIPTION_ERROR_CODES.START_IN_PAST) {
        setErrors({ start: error.message });
      } else if (
        error.code === SUBSCRIPTION_ERROR_CODES.END_IN_PAST ||
        error.code === SUBSCRIPTION_ERROR_CODES.END_BEFORE_START
      ) {
        setErrors({ end: error.message });
      } else if (error.status === NOT_FOUND_STATUS) {
        onGone();
      } else {
        setErrors({ form: error.message });
      }
    } finally {
      setIsPending(false);
    }
  };

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Sửa thời gian gói ${subscriptionTitle(item)}`}
      description={
        canEditStart
          ? "Gói chưa bắt đầu: sửa được cả ngày giờ bắt đầu và kết thúc."
          : "Gói đang chạy chỉ sửa được ngày giờ kết thúc. Đặt về bây giờ để kết thúc gói ngay."
      }
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
            <BoxedInput
              id="edit-start-date"
              label="Ngày bắt đầu"
              type="date"
              value={values.startDate}
              onChange={set("startDate", "start")}
              disabled={!canEditStart}
            />
            <BoxedInput
              id="edit-start-time"
              label="Giờ bắt đầu"
              type="time"
              value={values.startTime}
              onChange={set("startTime", "start")}
              disabled={!canEditStart}
            />
          </div>
          {errors.start && <ErrorLine message={errors.start} />}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
            <BoxedInput
              id="edit-end-date"
              label="Ngày kết thúc"
              type="date"
              value={values.endDate}
              onChange={set("endDate", "end")}
            />
            <BoxedInput
              id="edit-end-time"
              label="Giờ kết thúc"
              type="time"
              value={values.endTime}
              onChange={set("endTime", "end")}
            />
          </div>
          {errors.end && <ErrorLine message={errors.end} />}
        </div>
        <BoxedTextarea
          id="edit-note"
          label="Ghi chú"
          placeholder="VD: Bù 3 tháng cho gói Basic bị cắt do cấp nhầm"
          rows={2}
          maxLength={NOTE_MAX_LENGTH}
          value={values.note}
          onChange={set("note", "note")}
          error={errors.note}
        />
        {errors.form && <FormMessage tone="error">{errors.form}</FormMessage>}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            onClick={onClose}
          >
            Hủy
          </Button>
          <Button
            type="submit"
            disabled={isPending || !hasChanges}
            className={actionButton("primary")}
          >
            Lưu
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
