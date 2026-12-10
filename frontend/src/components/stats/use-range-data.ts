import { useEffect, useState } from "react";
import type { DateRange } from "@/lib/stats";

/**
 * Tải dữ liệu theo khoảng ngày. Đổi khoảng thì giữ dữ liệu cũ (làm mờ) tới khi có
 * dữ liệu mới, không nháy; bỏ kết quả về muộn của khoảng cũ. Lỗi hệ thống đã có toast.
 */
export function useRangeData<T>(
  load: (range: DateRange) => Promise<T>,
  range: DateRange,
) {
  const key = `${range.from}|${range.to}`;
  const [result, setResult] = useState<{ key: string; data: T }>();

  useEffect(() => {
    let isCurrent = true;

    load({ from: range.from, to: range.to })
      .then((data) => {
        if (isCurrent) setResult({ key, data });
      })
      .catch(() => undefined);

    return () => {
      isCurrent = false;
    };
    // load là hàm gọi API cố định của từng chỗ dùng
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data: result?.data, isStale: result?.key !== key };
}
