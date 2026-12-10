import { useEffect, useRef, useState, type PointerEvent } from "react";
import { formatNumber } from "@/lib/plans";
import {
  bucketLabel,
  bucketTitle,
  type StatsBucket,
  type StatsUnit,
} from "@/lib/stats";

const HEIGHT = 280;
// Lề trái/phải chứa số trên trục y
const AXIS_WIDTH = 48;
const PAD = { top: 12, bottom: 32 };
// Số nhãn tối đa dưới trục x (còn lại xem trong tooltip); mỗi nhãn cần ~80px
const MAX_X_LABELS = 7;
const X_LABEL_WIDTH = 80;
// Số khoảng chia trục y
const Y_STEPS = 4;

export interface LineSeries {
  values: number[];
  color: string;
  // "lượt xem", "đánh giá mới"... ghép sau số trong tooltip
  unitLabel: string;
}

// Bước "đẹp" (1, 2, 5 × 10^n) nhỏ nhất ≥ raw, tối thiểu 1 vì số lượt là số nguyên
function niceStep(raw: number) {
  if (raw <= 1) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));

  return (
    [1, 2, 5, 10].map((m) => m * power).find((value) => value >= raw) ?? raw
  );
}

// Trục y từ 0, đúng Y_STEPS khoảng để hai trục chung lưới
const axisOf = (values: number[]) => {
  const step = niceStep(Math.max(0, ...values) / Y_STEPS);
  return { step, max: step * Y_STEPS };
};

/**
 * Biểu đồ đường (Figma "Biểu đồ đường"), 1 hoặc 2 chuỗi trên cùng trục thời gian.
 * Chuỗi 1 dùng trục y trái; chuỗi 2 (nếu có) dùng trục y phải, số trên mỗi trục tô
 * màu đường của nó. Rê chuột hoặc chạm: đường dọc bám cột gần nhất + tooltip ghi
 * ngày và số của mọi chuỗi.
 */
export function LineChart({
  buckets,
  unit,
  series,
  ariaLabel,
}: {
  buckets: StatsBucket[];
  unit: StatsUnit;
  series: LineSeries[];
  ariaLabel: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);

    return () => observer.disconnect();
  }, []);

  const isDual = series.length > 1;
  const axes = series.map((item) => axisOf(item.values));
  const count = buckets.length;
  const left = AXIS_WIDTH;
  const right = isDual ? AXIS_WIDTH : 12;
  const plotWidth = Math.max(0, width - left - right);
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const x = (index: number) =>
    left + (count > 1 ? (index * plotWidth) / (count - 1) : plotWidth / 2);
  const y = (value: number, axis: number) =>
    PAD.top + plotHeight - (value / axes[axis].max) * plotHeight;
  const gridY = (step: number) =>
    PAD.top + plotHeight - (step / Y_STEPS) * plotHeight;
  const labelEvery = Math.ceil(
    count /
      Math.max(
        2,
        Math.min(MAX_X_LABELS, Math.floor(plotWidth / X_LABEL_WIDTH)),
      ),
  );

  const track = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = event.clientX - box.left - left;
    const index =
      count > 1 ? Math.round((position / plotWidth) * (count - 1)) : 0;
    setActive(Math.min(count - 1, Math.max(0, index)));
  };

  const tooltipLeft =
    active === null ? 0 : Math.min(Math.max(x(active), 90), width - 90);

  return (
    <div ref={ref} className="relative w-full" style={{ height: HEIGHT }}>
      {width > 0 && (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          aria-label={ariaLabel}
          onPointerMove={track}
          onPointerDown={track}
          onPointerLeave={() => setActive(null)}
          className="touch-pan-y select-none"
        >
          {Array.from({ length: Y_STEPS + 1 }, (_, step) => (
            <g key={step}>
              <line
                x1={left}
                x2={width - right}
                y1={gridY(step)}
                y2={gridY(step)}
                stroke="currentColor"
                strokeOpacity={step === 0 ? 0.3 : 0.08}
              />
              {axes.map((axis, i) => (
                <text
                  key={i}
                  x={i === 0 ? left - 10 : width - right + 10}
                  y={gridY(step)}
                  textAnchor={i === 0 ? "end" : "start"}
                  dominantBaseline="central"
                  // Một chuỗi: số màu chữ mờ; hai chuỗi: màu của đường để biết trục nào
                  fill={isDual ? series[i].color : undefined}
                  className={
                    isDual
                      ? "text-sm font-semibold"
                      : "fill-foreground/55 text-sm font-medium"
                  }
                >
                  {formatNumber(axis.step * step)}
                </text>
              ))}
            </g>
          ))}
          {buckets.map((bucket, i) =>
            i % labelEvery === 0 ? (
              <text
                key={bucket.start}
                x={x(i)}
                y={HEIGHT - 8}
                // Nhãn đầu/cuối canh vào trong để không bị cắt ở mép
                textAnchor={
                  i === 0 && count > 1
                    ? "start"
                    : i === count - 1 && count > 1
                      ? "end"
                      : "middle"
                }
                className="fill-foreground/55 text-sm font-medium"
              >
                {bucketLabel(bucket, unit)}
              </text>
            ) : null,
          )}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={PAD.top}
              y2={PAD.top + plotHeight}
              stroke="currentColor"
              strokeOpacity={0.25}
            />
          )}
          {series.map((item, axis) => (
            <path
              key={item.unitLabel}
              d={item.values
                .map((value, i) => `${i ? "L" : "M"}${x(i)},${y(value, axis)}`)
                .join(" ")}
              fill="none"
              stroke={item.color}
              strokeWidth={2.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {/* Một cột duy nhất thì không có đường: luôn hiện điểm */}
          {(active !== null || count === 1) &&
            series.map((item, axis) => (
              <circle
                key={item.unitLabel}
                cx={x(active ?? 0)}
                cy={y(item.values[active ?? 0], axis)}
                r={5}
                fill={item.color}
                stroke="#fff"
                strokeWidth={2}
              />
            ))}
        </svg>
      )}
      {active !== null && (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-[10px] bg-foreground px-3 py-2 whitespace-nowrap shadow-lg"
          style={{ left: tooltipLeft }}
        >
          <p className="text-sm font-semibold text-white/75">
            {bucketTitle(buckets[active])}
          </p>
          {series.map((item) => (
            <p
              key={item.unitLabel}
              className="flex items-center gap-2 text-[15px] font-bold text-white"
            >
              {isDual && (
                <span
                  className="h-0.5 w-3 rounded-full"
                  style={{ backgroundColor: item.color }}
                />
              )}
              {formatNumber(item.values[active])} {item.unitLabel}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
