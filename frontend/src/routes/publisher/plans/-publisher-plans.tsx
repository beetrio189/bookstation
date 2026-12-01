import { useEffect, useState } from "react";
import { PlanSummaryCard } from "@/components/plan-summary-card";
import { api } from "@/lib/api";
import {
  formatDate,
  formatNumber,
  groupPlans,
  isFreePlan,
  planFullName,
  type CurrentSubscription,
  type PublisherPlan,
} from "@/lib/plans";

// Gói hiện tại và mức đang dùng / giới hạn: "120/200.000 sách · 3/5 biên tập viên"
function CurrentPlan({ subscription }: { subscription: CurrentSubscription }) {
  const { current, usage } = subscription;

  return (
    <div className="flex flex-col gap-1.5 text-lg">
      <p className="font-bold">
        Gói hiện tại:{" "}
        {planFullName({
          name: current.planName,
          durationMonths: current.durationMonths,
        })}
        {current.periodEndsAt &&
          ` · hết hạn ${formatDate(current.periodEndsAt)}`}
      </p>
      <p className="font-medium">
        Đang dùng: {formatNumber(usage.books)}/{formatNumber(current.bookLimit)}{" "}
        sách · {formatNumber(usage.editors)}/{formatNumber(current.editorLimit)}{" "}
        biên tập viên
      </p>
    </div>
  );
}

/**
 * Theo Figma "NXB / Gói / Danh sách": gói hiện tại + các gói nhóm theo thời hạn, chỉ để
 * xem. Không còn mua gói trên hệ thống (chuyển khoản ngoài, KDV cấp gói thủ công);
 * gói trả phí canBuy = false thì làm mờ.
 */
export function PublisherPlans() {
  const [subscription, setSubscription] = useState<CurrentSubscription | null>(
    null,
  );
  const [items, setItems] = useState<PublisherPlan[] | null>(null);

  useEffect(() => {
    Promise.all([
      api<CurrentSubscription>("/publisher/subscription", { auth: true }),
      api<{ items: PublisherPlan[] }>("/publisher/plans", { auth: true }),
    ])
      .then(([current, { items }]) => {
        setSubscription(current);
        setItems(items);
      })
      .catch(() => undefined);
  }, []);

  return (
    <>
      <h1 className="mt-5 text-[28px] font-bold sm:mt-7 sm:text-[32px]">
        Gói hội viên
      </h1>

      {subscription && (
        <div className="mt-4">
          <CurrentPlan subscription={subscription} />
        </div>
      )}

      {items === null && (
        <p className="mt-6 text-lg font-medium text-foreground/50">
          Đang tải...
        </p>
      )}

      {items?.length === 0 && (
        <p className="mt-6 text-lg font-medium text-foreground/50">
          Hiện chưa có gói nào.
        </p>
      )}

      <div className="mt-6 flex flex-col gap-10 sm:mt-8">
        {items &&
          groupPlans(items).map(({ label, plans }) => (
            <section key={label} className="flex flex-col gap-4">
              <h2 className="text-[22px] font-bold">{label}</h2>
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                {plans.map((plan) =>
                  // Gói Free (nhóm "Mặc định"): chỉ để xem, không mua, không làm mờ
                  isFreePlan(plan) ? (
                    <PlanSummaryCard
                      key={plan.id}
                      title={plan.name}
                      plan={plan}
                    />
                  ) : (
                    // Đã có tiêu đề nhóm thời hạn nên thẻ chỉ ghi tên gói
                    <PlanSummaryCard
                      key={plan.id}
                      title={plan.name}
                      plan={plan}
                      dimmed={!plan.canBuy}
                    >
                      {!plan.canBuy && (
                        <p className="text-base font-medium text-[#ff6d6d]">
                          Số sách hoặc biên tập viên hiện có vượt giới hạn của
                          gói này
                        </p>
                      )}
                    </PlanSummaryCard>
                  ),
                )}
              </div>
            </section>
          ))}
      </div>
    </>
  );
}
