import { ChevronDown } from "lucide-react";
import { useState } from "react";
import {
  presetRange,
  RANGE_PRESETS,
  vietnamDate,
  type DateRange,
  type RangePreset,
} from "@/lib/stats";

/**
 * Khoảng ngày của một biểu đồ/bảng: mốc có sẵn (mặc định 30 ngày) hoặc tùy chọn.
 * `min` = ngày sớm nhất được chọn (ngày tạo NXB/sách, admin 01/01/2026).
 */
export function useStatsRange(min: string, initial: RangePreset = "30d") {
  const [preset, setPreset] = useState<RangePreset>(initial);
  const [custom, setCustom] = useState<DateRange>(() =>
    presetRange("30d", min),
  );
  const range = preset === "custom" ? custom : presetRange(preset, min);

  return { min, preset, setPreset, range, custom, setCustom };
}

export type StatsRangeState = ReturnType<typeof useStatsRange>;

const BOX_CLASS =
  "h-14 appearance-none rounded-[20px] border-2 border-foreground bg-white text-lg font-medium outline-none focus:border-primary";

/**
 * Figma "Ô chọn khoảng thời gian": dropdown mốc; chọn "Tùy chọn" thì hiện thêm hai ô
 * ngày (min = ngày sớm nhất, max = hôm nay; "Từ" không quá "Đến").
 */
export function RangeSelect({ state }: { state: StatsRangeState }) {
  const { min, preset, setPreset, custom, setCustom, range } = state;
  const today = vietnamDate();

  const choose = (value: RangePreset) => {
    // Mở "Tùy chọn" thì điền sẵn khoảng đang xem
    if (value === "custom" && preset !== "custom") setCustom(range);
    setPreset(value);
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="relative w-60">
        <span className="sr-only">Khoảng thời gian</span>
        <select
          value={preset}
          onChange={(event) => choose(event.target.value as RangePreset)}
          className={`${BOX_CLASS} w-full pr-12 pl-5`}
        >
          {RANGE_PRESETS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute top-1/2 right-5 size-5.5 -translate-y-1/2" />
      </label>
      {preset === "custom" && (
        <>
          <label className="flex items-center gap-2.5">
            <span className="text-[17px] font-semibold text-foreground/70">
              Từ
            </span>
            <input
              type="date"
              required
              value={custom.from}
              min={min}
              max={custom.to}
              onChange={(event) => {
                const from = event.target.value;
                // Xóa trắng hoặc nhập ngoài khoảng thì giữ ngày cũ
                if (from && from >= min && from <= custom.to) {
                  setCustom({ ...custom, from });
                }
              }}
              className={`${BOX_CLASS} px-4.5`}
            />
          </label>
          <label className="flex items-center gap-2.5">
            <span className="text-[17px] font-semibold text-foreground/70">
              Đến
            </span>
            <input
              type="date"
              required
              value={custom.to}
              min={custom.from}
              max={today}
              onChange={(event) => {
                const to = event.target.value;
                if (to && to >= custom.from && to <= today) {
                  setCustom({ ...custom, to });
                }
              }}
              className={`${BOX_CLASS} px-4.5`}
            />
          </label>
        </>
      )}
    </div>
  );
}
