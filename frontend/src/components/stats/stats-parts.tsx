import type { ReactNode } from "react";
import { formatNumber } from "@/lib/plans";
import type { RatingDistribution } from "@/lib/stats";
import { cn } from "@/lib/utils";

// Figma "Thẻ số liệu": nhãn mờ + số lớn
export function StatCard({
  label,
  value,
  className,
}: {
  label: string;
  value: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 rounded-[20px] bg-white px-7 py-5.5",
        className,
      )}
    >
      <p className="text-base font-bold text-foreground/60">{label}</p>
      <p className="text-[32px]/[1.2] font-bold">{value}</p>
    </div>
  );
}

// Khung trắng của một mục (biểu đồ, bảng): tiêu đề bên trái, ô chọn khoảng bên phải
export function StatsSection({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        "flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-9",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Figma "Hàng phân bố sao": 5★ → 1★, thanh vàng dài theo sao nhiều lượt nhất.
 * Số lượt luôn ghi bên phải nên không cần rê chuột.
 */
export function RatingBars({
  distribution,
}: {
  distribution: RatingDistribution;
}) {
  const stars = ["5", "4", "3", "2", "1"] as const;
  const max = Math.max(...stars.map((star) => distribution[star]));

  return (
    <ul className="flex flex-col gap-3.5">
      {stars.map((star) => (
        <li key={star} className="flex items-center gap-3.5">
          <span className="w-8.5 shrink-0 text-[17px] font-bold">{star}★</span>
          <span className="h-3 flex-1 overflow-hidden rounded-full bg-foreground/8">
            <span
              className="block h-full rounded-full bg-[#faa819]"
              style={{
                width: max > 0 ? `${(distribution[star] / max) * 100}%` : 0,
              }}
            />
          </span>
          <span className="w-16 shrink-0 text-right text-[17px] font-semibold text-foreground/75">
            {formatNumber(distribution[star])}
          </span>
        </li>
      ))}
    </ul>
  );
}

// Điểm "3,63" kiểu Việt
export const formatScore = (value: number) =>
  value.toLocaleString("vi-VN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// Khung giữ chỗ khi đang tải biểu đồ (đã có dữ liệu thì làm mờ, không nháy)
export function ChartSkeleton() {
  return <div className="h-70 animate-pulse rounded-xl bg-foreground/5" />;
}
