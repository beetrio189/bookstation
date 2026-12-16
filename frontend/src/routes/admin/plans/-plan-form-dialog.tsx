import { useEffect, useState, type FormEvent } from "react";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { BoxedInput } from "@/components/boxed-input";
import { BoxedSelect } from "@/components/boxed-select";
import { BoxedTextarea } from "@/components/boxed-textarea";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { api, ApiError, isSystemError } from "@/lib/api";
import {
  durationLabel,
  formatNumber,
  formatPrice,
  isFreePlan,
  isValidPlanName,
  normalizePlanName,
  PLAN_DESCRIPTION_MAX_LENGTH,
  PLAN_ERROR_CODES,
  PLAN_NAME_MAX_LENGTH,
  PLAN_NUMBER_MAX,
  PLAN_PRICE_MIN,
  PLAN_WEIGHT_MAX,
  planTitle,
  type PlanItem,
} from "@/lib/plans";
import { fetchSettings } from "@/lib/settings";

const NOT_FOUND_STATUS = 404;
const NOTE_MAX_LENGTH = 1000;

interface Values {
  name: string;
  durationMonths: string;
  price: string;
  bookLimit: string;
  editorLimit: string;
  featuredWeight: string;
  description: string;
  note: string;
}

type Errors = Partial<Record<keyof Values | "form", string>>;

const toValues = (plan?: PlanItem): Values => ({
  name: plan?.name ?? "",
  durationMonths: plan?.durationMonths ? String(plan.durationMonths) : "",
  price: plan ? String(plan.price) : "",
  bookLimit: plan ? String(plan.bookLimit) : "",
  editorLimit: plan ? String(plan.editorLimit) : "",
  featuredWeight: plan ? String(plan.featuredWeight) : "",
  description: plan?.description ?? "",
  note: "",
});

// Ô chỉ nhận chữ số: chuỗi rỗng = chưa nhập
const checkNumber = (value: string, label: string, min: number) => {
  if (value === "") {
    return `Vui lòng nhập ${label.toLowerCase()}`;
  }

  const number = Number(value);

  if (number < min) {
    return min > 0 ? `${label} phải lớn hơn 0` : `${label} không được âm`;
  }

  return number > PLAN_NUMBER_MAX ? `${label} quá lớn` : undefined;
};

const checkWeight = (value: string) => {
  if (value === "") {
    return "Vui lòng nhập trọng số";
  }

  const number = Number(value);

  return number < 1 || number > PLAN_WEIGHT_MAX
    ? `Trọng số từ 1 đến ${formatNumber(PLAN_WEIGHT_MAX)}`
    : undefined;
};

function validate(values: Values, isFree: boolean): Errors {
  const name = normalizePlanName(values.name);
  const errors: Errors = {
    name: !name
      ? "Vui lòng nhập tên gói"
      : !isValidPlanName(name)
        ? "Tên gói chỉ gồm chữ cái không dấu, chữ số và dấu cách"
        : undefined,
    price: isFree
      ? undefined
      : checkNumber(values.price, "Giá", PLAN_PRICE_MIN),
    bookLimit: checkNumber(values.bookLimit, "Số sách tối đa", 0),
    editorLimit: checkNumber(values.editorLimit, "Số biên tập viên tối đa", 0),
    // Gói Free không lên hàng "Sách mới từ…" nên không có trọng số
    featuredWeight: isFree ? undefined : checkWeight(values.featuredWeight),
    note: values.note.trim() ? undefined : "Vui lòng nhập ghi chú",
  };

  return Object.fromEntries(
    Object.entries(errors).filter(([, message]) => message),
  ) as Errors;
}

/**
 * Thêm gói (không truyền `plan`) hoặc sửa gói. Theo Figma "Gói / Thêm (hộp thoại)",
 * "Gói / Thêm (lỗi gói đã tồn tại)", "Gói / Sửa (hộp thoại)", "Gói / Sửa (gói Free)".
 * Sửa (PUT): không đổi được thời hạn (gói Free cũng không đổi được giá), gửi đủ
 * mọi trường; chưa đổi gì thì nút Lưu bị khóa.
 */
export function PlanFormDialog({
  plan,
  onClose,
  onSaved,
  onGone,
}: {
  plan?: PlanItem;
  onClose: () => void;
  onSaved: (message: string) => void;
  onGone: () => void;
}) {
  const isEdit = plan !== undefined;
  const isFree = plan !== undefined && isFreePlan(plan);
  const [values, setValues] = useState(() => toValues(plan));
  const [errors, setErrors] = useState<Errors>({});
  const [isPending, setIsPending] = useState(false);
  // Thêm gói: các thời hạn nhân viên kinh doanh cài ở trang Cài đặt
  const [durations, setDurations] = useState<number[]>();

  useEffect(() => {
    if (isEdit) {
      return;
    }

    fetchSettings()
      .then(({ planDurationMonths = [] }) => {
        setDurations(planDurationMonths);
        setValues((current) =>
          current.durationMonths
            ? current
            : {
                ...current,
                durationMonths: String(planDurationMonths[0] ?? ""),
              },
        );
      })
      .catch(() => undefined);
  }, [isEdit]);

  const set =
    (field: keyof Values, digitsOnly = false) =>
    (event: { target: { value: string } }) => {
      const value = digitsOnly
        ? event.target.value.replace(/\D/g, "")
        : event.target.value;
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({
        ...current,
        [field]: undefined,
        form: undefined,
      }));
    };

  const initial = toValues(plan);
  const name = normalizePlanName(values.name);
  const description = values.description.trim();

  // Ô đang có trên form, so với giá trị ban đầu để khóa nút Lưu khi chưa đổi gì
  const current = {
    name,
    price: values.price,
    bookLimit: values.bookLimit,
    editorLimit: values.editorLimit,
    featuredWeight: values.featuredWeight,
    description,
  };
  const hasChanges = (Object.keys(current) as (keyof typeof current)[]).some(
    (field) => current[field] !== initial[field],
  );
  // Gói Free: giá (0) và trọng số giữ nguyên giá trị đang lưu vì ô bị khóa
  const fields = {
    name,
    price: Number(values.price),
    bookLimit: Number(values.bookLimit),
    editorLimit: Number(values.editorLimit),
    featuredWeight: Number(values.featuredWeight),
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const found = validate(values, isFree);

    if (!isEdit && !values.durationMonths) {
      found.form = "Chưa có thời hạn gói nào, hãy thêm ở trang Cài đặt";
    }

    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    const note = values.note.trim();
    const durationMonths = Number(values.durationMonths);

    setIsPending(true);
    setErrors({});

    try {
      if (isEdit) {
        await api(`/admin/plans/${plan.id}`, {
          method: "PUT",
          auth: true,
          body: { ...fields, description, note },
        });
        onSaved(`Đã lưu gói ${planTitle({ ...plan, name })}`);
      } else {
        await api("/admin/plans", {
          method: "POST",
          auth: true,
          body: {
            ...fields,
            durationMonths,
            ...(description && { description }),
            note,
          },
        });
        onSaved(`Đã thêm gói ${name} (${durationMonths} tháng)`);
      }
    } catch (error) {
      // Lỗi hệ thống đã có toast (api.ts)
      if (!(error instanceof ApiError) || isSystemError(error.status)) {
        return;
      }

      if (isEdit && error.status === NOT_FOUND_STATUS) {
        onGone();
      } else if (error.code === PLAN_ERROR_CODES.PLAN_PRICE_TOO_LOW) {
        setErrors({ price: error.message });
      } else if (error.code === PLAN_ERROR_CODES.PLAN_ALREADY_EXISTS) {
        const months = plan?.durationMonths ?? durationMonths;
        setErrors({ name: `Gói ${name} ${months} tháng đã tồn tại` });
      } else {
        setErrors({ form: error.message });
      }
    } finally {
      setIsPending(false);
    }
  };

  const notePlaceholder = !isEdit
    ? "VD: Mở bán gói mới theo kế hoạch quý 1"
    : isFree
      ? "VD: Cho phép nhà xuất bản miễn phí đăng thử 5 cuốn"
      : "VD: Tăng hạn mức biên tập viên theo phản hồi";

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={isEdit ? `Sửa gói ${planTitle(plan)}` : "Thêm gói"}
      description="Tên gói chỉ gồm chữ cái không dấu, chữ số và dấu cách."
    >
      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
        <BoxedInput
          id="plan-name"
          label="Tên gói"
          placeholder="VD: Basic"
          maxLength={PLAN_NAME_MAX_LENGTH}
          autoComplete="off"
          value={values.name}
          onChange={set("name")}
          error={errors.name}
        />
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          {isEdit ? (
            <BoxedInput
              id="plan-duration"
              label="Thời hạn"
              value={durationLabel(plan)}
              disabled
            />
          ) : (
            <BoxedSelect
              id="plan-duration"
              label="Thời hạn"
              value={values.durationMonths}
              onChange={set("durationMonths")}
              disabled={!durations}
            >
              {!durations && <option value="">Đang tải...</option>}
              {durations?.map((months) => (
                <option key={months} value={months}>
                  {months} tháng
                </option>
              ))}
            </BoxedSelect>
          )}
          <BoxedInput
            id="plan-price"
            label="Giá (đồng)"
            placeholder="VD: 500000"
            inputMode="numeric"
            autoComplete="off"
            value={isFree ? formatPrice(0) : values.price}
            onChange={set("price", true)}
            disabled={isFree}
            error={errors.price}
          />
        </div>
        <div className="grid gap-6 sm:grid-cols-2 sm:gap-4">
          <BoxedInput
            id="plan-book-limit"
            label="Số sách tối đa"
            placeholder="VD: 100000"
            inputMode="numeric"
            autoComplete="off"
            value={values.bookLimit}
            onChange={set("bookLimit", true)}
            error={errors.bookLimit}
          />
          <BoxedInput
            id="plan-editor-limit"
            label="Số biên tập viên tối đa"
            placeholder="VD: 2"
            inputMode="numeric"
            autoComplete="off"
            value={values.editorLimit}
            onChange={set("editorLimit", true)}
            error={errors.editorLimit}
          />
        </div>
        <BoxedInput
          id="plan-featured-weight"
          label="Trọng số lên trang chủ"
          placeholder="VD: 1"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={isFree ? "Không áp dụng cho gói Free" : values.featuredWeight}
          onChange={set("featuredWeight", true)}
          disabled={isFree}
          error={errors.featuredWeight}
          hint={
            isFree
              ? 'Gói Free không lên hàng "Sách mới từ…" trên trang chủ.'
              : `Số nguyên từ 1 đến ${formatNumber(PLAN_WEIGHT_MAX)}. Trọng số càng cao, nhà xuất bản dùng gói càng hay xuất hiện ở hàng "Sách mới từ…" trên trang chủ.`
          }
        />
        <BoxedTextarea
          id="plan-description"
          label="Mô tả"
          placeholder="Không bắt buộc"
          rows={2}
          maxLength={PLAN_DESCRIPTION_MAX_LENGTH}
          value={values.description}
          onChange={set("description")}
        />
        <BoxedTextarea
          id="plan-note"
          label="Ghi chú"
          placeholder={notePlaceholder}
          rows={2}
          maxLength={NOTE_MAX_LENGTH}
          value={values.note}
          onChange={set("note")}
          error={errors.note}
        />
        {isEdit && (
          <p className="rounded-xl bg-primary/10 px-4 py-3 text-base/[1.4] font-semibold text-[#0078c8]">
            {isFree
              ? "Đổi hạn mức sẽ gửi email cho các nhà xuất bản đang ở gói Free."
              : "Đổi giá hoặc hạn mức sẽ gửi email cho các nhà xuất bản đang dùng gói này. Họ giữ hạn mức cũ đến hết kỳ."}
          </p>
        )}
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
            disabled={isPending || (isEdit && !hasChanges)}
            className={actionButton("primary")}
          >
            {isEdit ? "Lưu" : "Thêm gói"}
          </Button>
        </div>
      </form>
    </AppDialog>
  );
}
