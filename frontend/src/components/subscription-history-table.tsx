import type { ReactNode } from "react";
import { formatDate, formatNumber, formatPrice } from "@/lib/plans";
import {
  periodLabel,
  STATUS_CLASSES,
  STATUS_LABELS,
  subscriptionTitle,
  type SubscriptionItem,
} from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

// Từ xl là bảng theo Figma; hẹp hơn thì mỗi dòng thành một thẻ
const COLUMNS = {
  withActions:
    "xl:grid-cols-[minmax(0,1.1fr)_140px_minmax(0,1.5fr)_120px_110px_170px] xl:gap-x-4",
  readOnly:
    "xl:grid-cols-[minmax(0,1.1fr)_140px_minmax(0,1.8fr)_120px_110px] xl:gap-x-4",
};

export function StatusBadge({ item }: { item: SubscriptionItem }) {
  return (
    <span
      className={cn(
        "w-fit shrink-0 rounded-full px-3 py-1 text-[15px] font-bold",
        STATUS_CLASSES[item.status],
      )}
    >
      {STATUS_LABELS[item.status]}
    </span>
  );
}

/**
 * Bảng lịch sử gói (Figma "NXB / Chi tiết (KDV xem, lịch sử gói)",
 * "NXB / Gói hội viên (chủ nhà xuất bản xem)"). `actions` có thì thêm cột cuối.
 */
export function SubscriptionHistoryTable({
  items,
  actions,
}: {
  items: SubscriptionItem[] | undefined;
  actions?: (item: SubscriptionItem) => ReactNode;
}) {
  const columns = COLUMNS[actions ? "withActions" : "readOnly"];

  return (
    <div className="overflow-hidden rounded-[14px] border border-foreground/8">
      <div
        className={cn(
          "hidden h-14 items-center bg-foreground/4 px-7 text-base font-bold text-foreground/60 xl:grid",
          columns,
        )}
      >
        <span>Gói</span>
        <span>Giá thực thu</span>
        <span>Thời gian</span>
        <span>Trạng thái</span>
        <span>Ngày cấp</span>
        {actions && <span />}
      </div>

      {!items && (
        <p className="px-7 py-6 text-lg font-medium text-foreground/50">
          Đang tải...
        </p>
      )}

      {items?.length === 0 && (
        <p className="px-7 py-6 text-lg font-medium text-foreground/50">
          Chưa có lần cấp gói nào.
        </p>
      )}

      {items?.map((item) => (
        <div
          key={item.id}
          className={cn(
            "flex flex-col gap-2 border-t border-foreground/8 px-5 py-4 first:border-t-0 xl:grid xl:items-center xl:px-7 xl:py-5 xl:first:border-t",
            columns,
          )}
        >
          <span className="flex min-w-0 flex-col gap-1">
            <span className="flex items-center gap-2.5">
              <span className="text-lg font-bold wrap-anywhere">
                {subscriptionTitle(item)}
              </span>
              <span className="xl:hidden">
                <StatusBadge item={item} />
              </span>
            </span>
            <span className="text-[15px] font-medium text-foreground/60">
              {formatNumber(item.bookLimit)} sách ·{" "}
              {formatNumber(item.editorLimit)} biên tập viên
            </span>
          </span>
          <span className="text-[17px] font-semibold">
            <span className="text-foreground/60 xl:hidden">Giá thực thu: </span>
            {item.price === 0 ? "0 đ" : formatPrice(item.price)}
          </span>
          <span className="text-[17px] font-medium">{periodLabel(item)}</span>
          <span className="hidden xl:block">
            <StatusBadge item={item} />
          </span>
          <span className="text-[17px] font-semibold">
            <span className="text-foreground/60 xl:hidden">Ngày cấp: </span>
            {formatDate(item.createdAt)}
          </span>
          {actions && (
            <span className="flex gap-4.5 xl:justify-end">{actions(item)}</span>
          )}
        </div>
      ))}
    </div>
  );
}
