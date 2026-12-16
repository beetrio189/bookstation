import { Plus, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { actionButton } from "@/components/app-dialog";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { api, ApiError, isSystemError } from "@/lib/api";
import { getRole } from "@/lib/session";
import {
  fetchSettings,
  SETTING_RULES,
  SETTINGS_ROUTE,
  type SettingsView,
} from "@/lib/settings";
import { formatDateTime } from "@/lib/staff";
import { cn } from "@/lib/utils";

type ListName = "planDurationMonths" | "subscriptionExpiryReminderDays";
type NumberName =
  | "dailyReportLimit"
  | "featuredPublisherCacheMinutes"
  | "passwordResetDailyLimit"
  | "unverifiedAccountTtlDays";

// Ô số: giữ chuỗi để xóa trắng được khi đang gõ
type Draft = Partial<Record<ListName, number[]> & Record<NumberName, string>>;

const SECTIONS = {
  sales: [
    {
      kind: "list",
      name: "planDurationMonths",
      title: "Thời hạn gói",
      description: "Các thời hạn được chọn khi tạo gói hội viên.",
      label: "Thời hạn gói",
    },
    {
      kind: "list",
      name: "subscriptionExpiryReminderDays",
      title: "Nhắc gói sắp hết hạn",
      description:
        "Gửi mail cho chủ nhà xuất bản khi gói còn đúng số ngày này.",
      label: "Mốc nhắc",
    },
  ],
  moderator: [
    {
      kind: "number",
      name: "dailyReportLimit",
      title: "Khiếu nại",
      description: "Số khiếu nại tối đa mỗi độc giả được gửi trong 24 giờ.",
      label: "Số khiếu nại",
    },
    {
      kind: "number",
      name: "featuredPublisherCacheMinutes",
      title: "Nhà xuất bản nổi bật ở trang chủ",
      description:
        "Sau khoảng thời gian này, trang chủ bốc thăm nhà xuất bản khác.",
      label: "Thời gian",
    },
  ],
  admin: [
    {
      kind: "number",
      name: "passwordResetDailyLimit",
      title: "Đặt lại mật khẩu",
      description:
        "Số lần tối đa đặt lại mật khẩu cho mỗi tài khoản nhà xuất bản hoặc biên tập viên trong 24 giờ.",
      label: "Số lần",
    },
    {
      kind: "number",
      name: "unverifiedAccountTtlDays",
      title: "Tài khoản chưa xác thực email",
      description:
        "Tự xóa tài khoản độc giả chưa xác thực email sau số ngày này.",
      label: "Số ngày",
    },
  ],
} as const satisfies Record<
  keyof typeof SETTINGS_ROUTE,
  readonly (
    | {
        kind: "list";
        name: ListName;
        title: string;
        description: string;
        label: string;
      }
    | {
        kind: "number";
        name: NumberName;
        title: string;
        description: string;
        label: string;
      }
  )[]
>;

type SettingsRole = keyof typeof SETTINGS_ROUTE;

const isSettingsRole = (role: string | null): role is SettingsRole =>
  role !== null && role in SETTINGS_ROUTE;

// Thời hạn gói tăng dần, mốc nhắc giảm dần (giống BE)
const sortList = (name: ListName, values: number[]) =>
  [...values].sort((a, b) => (name === "planDurationMonths" ? a - b : b - a));

const toDraft = (view: SettingsView): Draft => {
  const draft: Draft = {};

  for (const name of [
    "planDurationMonths",
    "subscriptionExpiryReminderDays",
  ] as const) {
    const value = view[name];
    if (value) draft[name] = value;
  }

  for (const name of [
    "dailyReportLimit",
    "featuredPublisherCacheMinutes",
    "passwordResetDailyLimit",
    "unverifiedAccountTtlDays",
  ] as const) {
    const value = view[name];
    if (value !== undefined) draft[name] = String(value);
  }

  return draft;
};

const rangeError = (
  name: ListName | NumberName,
  label: string,
  value: string,
) => {
  const { min, max, unit } = SETTING_RULES[name];
  const number = Number(value);

  if (value === "") {
    return `Vui lòng nhập ${label.toLowerCase()}`;
  }

  return number < min || number > max
    ? `${label} từ ${min} đến ${max.toLocaleString("vi-VN")}${unit ? ` ${unit}` : ""}`
    : undefined;
};

/**
 * Figma "Cài đặt / Nhân viên kinh doanh | Kiểm duyệt viên | Quản trị viên": mỗi role chỉ
 * thấy và sửa phần của mình. Không ô ghi chú, không hộp thoại xác nhận; nút Lưu chỉ bật
 * khi có thay đổi, Hoàn tác đưa về giá trị đang lưu.
 */
export function SettingsPage() {
  const role = getRole();
  const [saved, setSaved] = useState<SettingsView>();
  const [draft, setDraft] = useState<Draft>({});
  const [errors, setErrors] = useState<Partial<Record<string, string>>>({});
  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    fetchSettings()
      .then((view) => {
        setSaved(view);
        setDraft(toDraft(view));
      })
      .catch(() => undefined);
  }, []);

  if (!isSettingsRole(role)) {
    return null;
  }

  const sections = SECTIONS[role];
  const hasChanges =
    saved !== undefined &&
    JSON.stringify(draft) !== JSON.stringify(toDraft(saved));

  const change = (name: ListName | NumberName, value: number[] | string) => {
    setDraft((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setFormError("");
  };

  const reset = () => {
    if (saved) {
      setDraft(toDraft(saved));
      setErrors({});
      setFormError("");
    }
  };

  const save = async () => {
    const found: Record<string, string> = {};
    const body: Record<string, number | number[]> = {};

    for (const section of sections) {
      if (section.kind === "list") {
        const values = draft[section.name] ?? [];

        if (values.length === 0) {
          found[section.name] = `Cần ít nhất 1 ${section.label.toLowerCase()}`;
        }

        body[section.name] = values;
      } else {
        const value = draft[section.name] ?? "";
        const error = rangeError(section.name, section.label, value);

        if (error) {
          found[section.name] = error;
        }

        body[section.name] = Number(value);
      }
    }

    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }

    setIsSaving(true);

    try {
      const view = await api<SettingsView>(SETTINGS_ROUTE[role], {
        method: "PUT",
        auth: true,
        body,
      });

      setSaved(view);
      setDraft(toDraft(view));
      toast.success("Đã lưu cài đặt");
    } catch (error) {
      // Lỗi hệ thống đã có toast (api.ts)
      if (error instanceof ApiError && !isSystemError(error.status)) {
        setFormError(error.message);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Cài đặt
      </h1>
      {saved?.updatedAt && (
        <p className="mt-2 text-[17px] font-semibold text-foreground/60">
          Cập nhật lần cuối: {formatDateTime(saved.updatedAt)}
        </p>
      )}

      <div className="mt-6 w-full max-w-240 sm:mt-8">
        <div className="flex flex-col rounded-[20px] bg-white px-5 py-1 sm:px-10 sm:py-3">
          {!saved && (
            <p className="py-6 text-lg font-medium text-foreground/50">
              Đang tải...
            </p>
          )}
          {saved &&
            sections.map((section, index) => (
              <Section
                key={section.name}
                title={section.title}
                description={section.description}
                first={index === 0}
              >
                {section.kind === "list" ? (
                  <ListField
                    name={section.name}
                    label={section.label}
                    values={draft[section.name] ?? []}
                    error={errors[section.name]}
                    onChange={(values) => change(section.name, values)}
                  />
                ) : (
                  <NumberField
                    name={section.name}
                    label={section.label}
                    value={draft[section.name] ?? ""}
                    error={errors[section.name]}
                    onChange={(value) => change(section.name, value)}
                  />
                )}
              </Section>
            ))}
        </div>

        {formError && (
          <div className="mt-4">
            <FormMessage tone="error">{formError}</FormMessage>
          </div>
        )}

        <div className="mt-7 flex justify-end gap-3">
          <Button
            type="button"
            className={actionButton("secondary")}
            disabled={!hasChanges || isSaving}
            onClick={reset}
          >
            Hoàn tác
          </Button>
          <Button
            type="button"
            className={actionButton("primary")}
            disabled={!hasChanges || isSaving}
            onClick={() => void save()}
          >
            Lưu thay đổi
          </Button>
        </div>
      </div>
    </>
  );
}

function Section({
  title,
  description,
  first,
  children,
}: {
  title: string;
  description: string;
  first: boolean;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-4 py-6 sm:py-7",
        !first && "border-t border-foreground/10",
      )}
    >
      <div className="flex flex-col gap-1.5">
        <h2 className="text-[22px] font-bold">{title}</h2>
        <p className="text-[17px]/[1.4] font-medium text-foreground/75">
          {description}
        </p>
      </div>
      {children}
    </section>
  );
}

// Ô số cao 50, bo 14 như Figma; viền đỏ khi lỗi
function NumberInput({
  id,
  label,
  value,
  unit,
  error,
  onChange,
  onEnter,
}: {
  id: string;
  label: string;
  value: string;
  unit: string;
  error?: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
}) {
  return (
    <span className="flex items-center gap-3">
      <input
        id={id}
        aria-label={label}
        aria-invalid={error ? true : undefined}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={value}
        onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
        onKeyDown={(event) => {
          if (event.key === "Enter" && onEnter) {
            event.preventDefault();
            onEnter();
          }
        }}
        className={cn(
          "h-12.5 w-30 rounded-[14px] border-2 bg-white px-4.5 text-lg font-semibold outline-none focus:border-primary",
          error
            ? "border-[#ff6d6d] focus:border-[#ff6d6d]"
            : "border-foreground",
        )}
      />
      {unit && <span className="text-lg font-semibold">{unit}</span>}
    </span>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="text-[15px] font-semibold text-[#ff6d6d]">
      {message}
    </p>
  ) : null;
}

function NumberField({
  name,
  label,
  value,
  error,
  onChange,
}: {
  name: NumberName;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <NumberInput
        id={`setting-${name}`}
        label={label}
        value={value}
        unit={SETTING_RULES[name].unit}
        error={error}
        onChange={onChange}
      />
      <FieldError message={error} />
    </div>
  );
}

function ListField({
  name,
  label,
  values,
  error,
  onChange,
}: {
  name: ListName;
  label: string;
  values: number[];
  error?: string;
  onChange: (values: number[]) => void;
}) {
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState("");
  const { unit, maxItems } = SETTING_RULES[name];

  const add = () => {
    const error =
      rangeError(name, label, input) ??
      (values.includes(Number(input))
        ? `${label} này đã có trong danh sách`
        : values.length >= maxItems
          ? `Tối đa ${maxItems} ${label.toLowerCase()}`
          : undefined);

    if (error) {
      setInputError(error);
      return;
    }

    onChange(sortList(name, [...values, Number(input)]));
    setInput("");
    setInputError("");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2.5">
        {values.length === 0 && (
          <span className="py-2 text-[17px] font-medium text-foreground/50">
            Chưa có mốc nào
          </span>
        )}
        {values.map((value) => (
          <span
            key={value}
            className="flex items-center gap-2 rounded-full bg-foreground/8 py-2 pr-2.5 pl-4 text-[17px] font-semibold"
          >
            {value} {unit}
            <button
              type="button"
              aria-label={`Bỏ ${value} ${unit}`}
              onClick={() => onChange(values.filter((item) => item !== value))}
              className="rounded-full p-0.5 hover:bg-foreground/10"
            >
              <X className="size-4.5" strokeWidth={2.5} />
            </button>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <NumberInput
          id={`setting-${name}`}
          label={`Thêm ${label.toLowerCase()}`}
          value={input}
          unit={unit}
          error={inputError}
          onChange={(value) => {
            setInput(value);
            setInputError("");
          }}
          onEnter={add}
        />
        <Button
          type="button"
          className={cn(actionButton("secondary"), "min-w-0 px-5")}
          onClick={add}
        >
          <Plus strokeWidth={2.5} />
          Thêm
        </Button>
      </div>
      <FieldError message={inputError || error} />
    </div>
  );
}
