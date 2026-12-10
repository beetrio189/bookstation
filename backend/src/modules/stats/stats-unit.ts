export type StatsUnit = 'day' | 'week' | 'month' | 'year';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Đơn vị cột theo độ dài khoảng (tính cả 2 đầu): ≤ 31 ngày → ngày, ≤ 183 (≈ 6 tháng)
 * → tuần (thứ Hai – Chủ nhật), ≤ 731 (≈ 2 năm) → tháng, dài hơn → năm.
 */
export const statsUnit = (from: string, to: string): StatsUnit => {
  const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;

  if (days <= 31) {
    return 'day';
  }
  if (days <= 183) {
    return 'week';
  }
  if (days <= 731) {
    return 'month';
  }

  return 'year';
};

export interface StatsBucket {
  start: string;
  end: string;
}
