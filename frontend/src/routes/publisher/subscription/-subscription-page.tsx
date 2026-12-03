import { useEffect, useState } from "react";
import { Pagination } from "@/components/admin/pagination";
import { SubscriptionHistoryTable } from "@/components/subscription-history-table";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/moderators";
import { formatNumber, type CurrentSubscription } from "@/lib/plans";
import {
  CONTACT_EMAIL,
  type SubscriptionPage as HistoryPage,
} from "@/lib/subscriptions";

const PAGE_SIZE = 20;

/**
 * Theo Figma "NXB / Gói hội viên (chủ nhà xuất bản xem)": gói hiện tại kèm mức đã
 * dùng, rồi lịch sử gói (chỉ xem, có giá thực thu).
 */
export function SubscriptionPage() {
  const [current, setCurrent] = useState<CurrentSubscription>();
  const [page, setPage] = useState(1);
  const [history, setHistory] = useState<HistoryPage>();

  useEffect(() => {
    api<CurrentSubscription>("/publisher/subscription", { auth: true })
      .then(setCurrent)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    api<HistoryPage>(
      `/publisher/subscription-history?page=${page}&limit=${PAGE_SIZE}`,
      { auth: true },
    )
      .then(setHistory)
      .catch(() => undefined);
  }, [page]);

  const plan = current?.current;

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Gói hội viên
      </h1>

      <section className="mt-6 flex flex-col gap-3.5 rounded-[20px] bg-white px-5 py-6 sm:mt-8 sm:px-12 sm:py-9">
        <p className="text-base font-bold text-foreground/60">Gói hiện tại</p>
        {plan && current ? (
          <>
            <p className="text-[28px] font-bold wrap-anywhere">
              {plan.planName}
              {plan.durationMonths && ` ${plan.durationMonths} tháng`}
            </p>
            <p className="text-lg font-medium text-foreground/75">
              {plan.periodEndsAt
                ? `Đến ${formatDateTime(plan.periodEndsAt)}`
                : "Không thời hạn"}
            </p>
            <p className="text-[17px] font-semibold">
              Đã dùng {formatNumber(current.usage.books)} /{" "}
              {formatNumber(plan.bookLimit)} sách ·{" "}
              {formatNumber(current.usage.editors)} /{" "}
              {formatNumber(plan.editorLimit)} biên tập viên
            </p>
          </>
        ) : (
          <p className="text-lg font-medium text-foreground/50">Đang tải...</p>
        )}
        <p className="text-base font-medium text-foreground/60">
          Muốn gia hạn hoặc đổi gói? Gửi email tới{" "}
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="font-bold text-primary hover:underline"
          >
            {CONTACT_EMAIL}
          </a>
        </p>
      </section>

      <section className="mt-8 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-11">
        <h2 className="text-2xl font-bold">Lịch sử gói</h2>
        <div>
          <SubscriptionHistoryTable items={history?.items} />
          {history && (
            <Pagination
              page={history.page}
              limit={history.limit}
              total={history.total}
              totalPages={history.totalPages}
              unit="lần cấp gói"
              onChange={setPage}
            />
          )}
        </div>
      </section>
    </>
  );
}
