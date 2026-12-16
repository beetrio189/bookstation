import { useEffect, useState, type FormEvent } from "react";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedSelect } from "@/components/boxed-select";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { api, ApiError, isSystemError } from "@/lib/api";
import { formatPrice, isFreePlan, type PlanItem } from "@/lib/plans";
import {
  addMonthsLabel,
  PRICE_MAX,
  START_GRACE_MS,
  SUBSCRIPTION_ERROR_CODES,
  toVietnamInputs,
  toVietnamIso,
} from "@/lib/subscriptions";

const NOT_FOUND_STATUS = 404;
const NOTE_MAX_LENGTH = 1000;

interface Values {
  planId: string;
  date: string;
  time: string;
  price: string;
  note: string;
}

type Errors = Partial<Record<keyof Values | "start" | "form", string>>;

function validate(values: Values): Errors {
  const startsAt = new Date(toVietnamIso(values.date, values.time));
  const price = Number(values.price);
  const errors: Errors = {
    planId: values.planId ? undefined : "Vui lòng chọn gói",
    start:
      !values.date || !values.time
        ? "Vui lòng nhập ngày giờ bắt đầu"
        : startsAt.getTime() < Date.now() - START_GRACE_MS
          ? "Thời điểm bắt đầu không được ở quá khứ"
          : undefined,
    price:
      values.price === ""
        ? "Vui lòng nhập giá thực thu"
        : price > PRICE_MAX
          ? "Giá quá lớn"
          : undefined,
    note: values.note.trim() ? undefined : "Vui lòng nhập ghi chú",
  };

  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message),
  ) as Errors;
}

/**
 * Theo Figma "NXB / Cấp gói (hộp thoại)". Chọn gói trả phí, ngày giờ bắt đầu (giờ
 * Việt Nam, mặc định bây giờ), giá thực thu (điền sẵn giá gói), ghi chú.
 */
export function GrantSubscriptionDialog({
  publisherId,
  publisherName,
  onClose,
  onSaved,
  onGone,
}: {
  publisherId: string;
  publisherName: string;
  onClose: () => void;
  onSaved: (message: string) => void;
  onGone: () => void;
}) {
  const [plans, setPlans] = useState<PlanItem[]>();
  const [values, setValues] = useState<Values>(() => ({
    planId: "",
    ...toVietnamInputs(new Date()),
    price: "",
    note: "",
  }));
  const [errors, setErrors] = useState<Errors>({});
  const [isPending, setIsPending] = useState(false);

  const loadPlans = () =>
    api<{ items: PlanItem[] }>("/admin/plans", { auth: true })
      .then(({ items }) => setPlans(items.filter((plan) => !isFreePlan(plan))))
      .catch(() => undefined);

  useEffect(() => {
    void loadPlans();
  }, []);

  const plan = plans?.find((item) => item.id === values.planId);

  const set =
    (field: keyof Values) => (event: { target: { value: string } }) => {
      const value =
        field === "price"
          ? event.target.value.replace(/\D/g, "")
          : event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({
        ...current,
        [field]: undefined,
        ...((field === "date" || field === "time") && { start: undefined }),
        form: undefined,
      }));
    };

  // Đổi gói thì điền lại giá theo giá gói (nhân viên kinh doanh sửa theo hóa đơn nếu khác)
  const choosePlan = (event: { target: { value: string } }) => {
    const chosen = plans?.find((item) => item.id === event.target.value);
    setValues((current) => ({
      ...current,
      planId: event.target.value,
      price: chosen ? String(chosen.price) : current.price,
    }));
    setErrors((current) => ({
      ...current,
      planId: undefined,
      price: undefined,
      form: undefined,
    }));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(values);

    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    setIsPending(true);
    setErrors({});

    try {
      await api(`/admin/publishers/${publisherId}/subscriptions`, {
        method: "POST",
        auth: true,
        body: {
          planId: values.planId,
          startsAt: toVietnamIso(values.date, values.time),
          price: Number(values.price),
          note: values.note.trim(),
        },
      });
      onSaved(
        `Đã cấp gói ${plan?.name} ${plan?.durationMonths} tháng cho ${publisherName}`,
      );
    } catch (error) {
      // Lỗi hệ thống đã có toast (api.ts)
      if (!(error instanceof ApiError) || isSystemError(error.status)) {
        return;
      }

      if (error.code === SUBSCRIPTION_ERROR_CODES.START_IN_PAST) {
        setErrors({ start: error.message });
      } else if (
        error.code === SUBSCRIPTION_ERROR_CODES.PLAN_NOT_FOUND ||
        error.code === SUBSCRIPTION_ERROR_CODES.PLAN_NOT_GRANTABLE
      ) {
        setErrors({ planId: error.message });
        setValues((current) => ({ ...current, planId: "" }));
        void loadPlans();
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
      title={`Cấp gói cho ${publisherName}`}
      description="Nhà xuất bản thanh toán ngoài hệ thống. Hệ thống không gửi email, hãy gửi kèm hóa đơn."
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <BoxedSelect
            id="grant-plan"
            label="Gói"
            value={values.planId}
            onChange={choosePlan}
            aria-invalid={errors.planId ? true : undefined}
          >
            <option value="" disabled>
              {plans ? "Chọn gói" : "Đang tải..."}
            </option>
            {plans?.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} {item.durationMonths} tháng –{" "}
                {formatPrice(item.price)}
              </option>
            ))}
          </BoxedSelect>
          {errors.planId ? (
            <p
              role="alert"
              className="text-[15px] font-semibold text-[#ff6d6d]"
            >
              {errors.planId}
            </p>
          ) : (
            plan && (
              <p className="text-[15px] font-semibold text-foreground/55">
                {plan.bookLimit.toLocaleString("vi-VN")} sách ·{" "}
                {plan.editorLimit} biên tập viên
              </p>
            )
          )}
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
            <BoxedInput
              id="grant-date"
              label="Ngày bắt đầu"
              type="date"
              value={values.date}
              onChange={set("date")}
            />
            <BoxedInput
              id="grant-time"
              label="Giờ bắt đầu"
              type="time"
              value={values.time}
              onChange={set("time")}
            />
          </div>
          {errors.start ? (
            <p
              role="alert"
              className="text-[15px] font-semibold text-[#ff6d6d]"
            >
              {errors.start}
            </p>
          ) : (
            plan &&
            values.date &&
            values.time && (
              <p className="text-[15px] font-semibold text-foreground/55">
                Kết thúc dự kiến:{" "}
                {addMonthsLabel(
                  values.date,
                  values.time,
                  plan.durationMonths ?? 0,
                )}{" "}
                (theo giờ Việt Nam)
              </p>
            )
          )}
        </div>
        <BoxedInput
          id="grant-price"
          label="Giá thực thu (đồng)"
          placeholder="VD: 1500000"
          inputMode="numeric"
          autoComplete="off"
          value={values.price}
          onChange={set("price")}
          error={errors.price}
          hint="Điền sẵn giá gói, sửa theo số tiền trên hóa đơn. Nhập 0 nếu tặng gói."
        />
        <BoxedTextarea
          id="grant-note"
          label="Ghi chú"
          placeholder="VD: Hóa đơn số 0123 ngày 02/12/2026"
          rows={2}
          maxLength={NOTE_MAX_LENGTH}
          value={values.note}
          onChange={set("note")}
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
            disabled={isPending}
            className={actionButton("primary")}
          >
            Cấp gói
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
