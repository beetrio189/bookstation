import { useState } from "react";
import { formatNumber } from "@/lib/plans";

// Bảng màu phân loại (skill dataviz, đã kiểm tra mù màu), gán cố định theo thứ tự lựa chọn
const COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
];
// Từ phần tử thứ 8 trở đi gộp thành "Khác" màu xám, không sinh thêm màu
const OTHER_COLOR = "#9a9aa0";
const SIZE = 240;
const R = SIZE / 2;

const percent = (count: number, total: number) =>
  `${(Math.round((count / total) * 1000) / 10).toLocaleString("vi-VN")}%`;

const point = (angle: number, radius: number) =>
  [R + radius * Math.cos(angle), R + radius * Math.sin(angle)] as const;

interface Slice {
  label: string;
  count: number;
  color: string;
}

/**
 * Figma "NXB / Khảo sát / Kết quả – Tóm tắt": biểu đồ tròn + chú thích (màu, chữ, số, %).
 * Chú thích luôn có số nên không phụ thuộc vào màu; rê chuột vào miếng thì hiện số.
 */
export function PieChart({
  items,
}: {
  items: { answer: string; count: number }[];
}) {
  const [active, setActive] = useState<number | null>(null);
  const total = items.reduce((sum, item) => sum + item.count, 0);
  const colorOf = (index: number) =>
    index < COLORS.length ? COLORS[index] : OTHER_COLOR;

  const slices: Slice[] = items
    .slice(0, COLORS.length)
    .map((item, i) => ({
      label: item.answer,
      count: item.count,
      color: COLORS[i],
    }));
  const rest = items.slice(COLORS.length);
  if (rest.length > 0) {
    slices.push({
      label: "Khác",
      count: rest.reduce((sum, item) => sum + item.count, 0),
      color: OTHER_COLOR,
    });
  }

  const turn = (count: number) =>
    total > 0 ? (2 * Math.PI * count) / total : 0;
  const shapes = slices
    .map((slice, index) => ({
      ...slice,
      index,
      start:
        -Math.PI / 2 +
        turn(slices.slice(0, index).reduce((sum, item) => sum + item.count, 0)),
      sweep: turn(slice.count),
    }))
    .filter((shape) => shape.count > 0);

  const hovered =
    active === null ? null : shapes.find((s) => s.index === active);

  return (
    <div className="flex flex-col items-center gap-8 pt-5 sm:flex-row sm:items-center sm:gap-16">
      <div className="relative shrink-0">
        <svg
          width={SIZE}
          height={SIZE}
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label="Biểu đồ tròn số câu trả lời của từng lựa chọn"
          onMouseLeave={() => setActive(null)}
        >
          {shapes.length === 1 ? (
            <circle
              cx={R}
              cy={R}
              r={R}
              fill={shapes[0].color}
              onMouseEnter={() => setActive(shapes[0].index)}
            />
          ) : (
            shapes.map((shape) => {
              const [x1, y1] = point(shape.start, R);
              const [x2, y2] = point(shape.start + shape.sweep, R);
              const large = shape.sweep > Math.PI ? 1 : 0;

              return (
                <path
                  key={shape.index}
                  d={`M${R},${R} L${x1},${y1} A${R},${R} 0 ${large} 1 ${x2},${y2} Z`}
                  fill={shape.color}
                  // Khe trắng 2px giữa các miếng
                  stroke="#fff"
                  strokeWidth={2}
                  strokeLinejoin="round"
                  opacity={active === null || active === shape.index ? 1 : 0.55}
                  onMouseEnter={() => setActive(shape.index)}
                />
              );
            })
          )}
          {shapes.map((shape) => {
            // Chỉ ghi % trong miếng đủ lớn
            if (shape.count / total < 0.08) return null;
            const [x, y] =
              shapes.length === 1
                ? [R, R]
                : point(shape.start + shape.sweep / 2, R * 0.62);

            return (
              <text
                key={`label-${shape.index}`}
                x={x}
                y={y}
                textAnchor="middle"
                dominantBaseline="central"
                className="pointer-events-none fill-white text-base font-bold"
              >
                {percent(shape.count, total)}
              </text>
            );
          })}
        </svg>
        {hovered && (
          <div className="pointer-events-none absolute top-2 left-1/2 max-w-60 -translate-x-1/2 rounded-[10px] bg-foreground px-3 py-2 text-[15px] font-semibold text-white shadow-lg">
            <span className="wrap-anywhere">{hovered.label}</span>
            <span className="block text-white/75">
              {formatNumber(hovered.count)} · {percent(hovered.count, total)}
            </span>
          </div>
        )}
      </div>

      <ul className="flex min-w-0 flex-col gap-3 self-stretch sm:self-center">
        {items.map((item, index) => (
          <li
            key={item.answer}
            className="flex min-w-0 items-start gap-2.5 text-[17px]"
            onMouseEnter={() =>
              setActive(index < COLORS.length ? index : COLORS.length)
            }
            onMouseLeave={() => setActive(null)}
          >
            <span
              className="mt-1.5 size-3.5 shrink-0 rounded-full"
              style={{ backgroundColor: colorOf(index) }}
            />
            <span className="min-w-0 font-semibold wrap-anywhere">
              {item.answer}
            </span>
            <span className="shrink-0 font-medium text-foreground/55">
              {formatNumber(item.count)} ·{" "}
              {total > 0 ? percent(item.count, total) : "0%"}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
