import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { Pagination } from "@/components/admin/pagination";
import { actionButton } from "@/components/app-dialog";
import { SubscriptionHistoryTable } from "@/components/subscription-history-table";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
  periodLabel,
  subscriptionTitle,
  type SubscriptionItem,
  type SubscriptionPage,
} from "@/lib/subscriptions";
import { EditSubscriptionDialog } from "./-edit-subscription-dialog";
import { GrantSubscriptionDialog } from "./-grant-subscription-dialog";

const PAGE_SIZE = 20;

type Dialog =
  | { kind: "grant" }
  | { kind: "edit"; item: SubscriptionItem }
  | { kind: "cancel"; item: SubscriptionItem };

/**
 * Khung "Lịch sử gói" dưới thông tin NXB, chỉ nhân viên kinh doanh thấy
 * (Figma "NXB / Chi tiết (KDV xem, lịch sử gói)" và các hộp thoại cấp / sửa / hủy).
 * Gói đã hẹn: Sửa thời gian + Hủy; gói đang chạy: Sửa thời gian; còn lại không có nút.
 */
export function SubscriptionHistory({
  publisherId,
  publisherName,
  onChanged,
  onGone,
}: {
  publisherId: string;
  publisherName: string;
  // Gói hiện tại ở khung trên có thể đổi theo
  onChanged: () => void;
  onGone: () => void;
}) {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<SubscriptionPage>();
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(() => {
    api<SubscriptionPage>(
      `/admin/publishers/${publisherId}/subscriptions?page=${page}&limit=${PAGE_SIZE}`,
      { auth: true },
    )
      .then(setData)
      .catch(() => undefined);
  }, [publisherId, page]);

  useEffect(load, [load]);

  const close = () => setDialog(null);
  const saved = (message: string) => {
    close();
    toast.success(message);
    load();
    onChanged();
  };
  const gone = () => {
    close();
    onGone();
  };

  return (
    <section className="mt-8 flex flex-col gap-6 rounded-[20px] bg-white px-5 py-6 sm:px-12 sm:py-11">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 className="text-2xl font-bold">Lịch sử gói</h2>
        <Button
          className={actionButton("primary")}
          onClick={() => setDialog({ kind: "grant" })}
        >
          <Plus strokeWidth={2.5} />
          Cấp gói
        </Button>
      </div>

      <div>
        <SubscriptionHistoryTable
          items={data?.items}
          actions={(item) =>
            (item.status === "scheduled" || item.status === "active") && (
              <>
                <button
                  type="button"
                  className="text-[17px] font-bold text-primary hover:underline"
                  onClick={() => setDialog({ kind: "edit", item })}
                >
                  Sửa thời gian
                </button>
                {item.status === "scheduled" && (
                  <button
                    type="button"
                    className="text-[17px] font-bold text-[#ff6d6d] hover:underline"
                    onClick={() => setDialog({ kind: "cancel", item })}
                  >
                    Hủy
                  </button>
                )}
              </>
            )
          }
        />
        {data && (
          <Pagination
            page={data.page}
            limit={data.limit}
            total={data.total}
            totalPages={data.totalPages}
            unit="lần cấp gói"
            onChange={setPage}
          />
        )}
      </div>

      {dialog?.kind === "grant" && (
        <GrantSubscriptionDialog
          publisherId={publisherId}
          publisherName={publisherName}
          onClose={close}
          onSaved={saved}
          onGone={gone}
        />
      )}
      {dialog?.kind === "edit" && (
        <EditSubscriptionDialog
          item={dialog.item}
          onClose={close}
          onSaved={saved}
          onGone={gone}
        />
      )}
      {dialog?.kind === "cancel" && (
        <NoteConfirmDialog
          open
          onOpenChange={(open) => !open && close()}
          title={`Hủy gói hẹn ${subscriptionTitle(dialog.item)}?`}
          description={`Gói ${subscriptionTitle(dialog.item)} (${periodLabel(dialog.item)}) sẽ bị hủy và không được kích hoạt. Gói đang chạy của nhà xuất bản không bị ảnh hưởng.`}
          placeholder="VD: Cấp nhầm gói, nhà xuất bản chưa thanh toán"
          confirmLabel="Hủy gói"
          kind="danger"
          submit={(note) =>
            api(`/admin/subscriptions/${dialog.item.id}`, {
              method: "DELETE",
              auth: true,
              silent: true,
              body: { note },
            })
          }
          onDone={() =>
            saved(`Đã hủy gói hẹn ${subscriptionTitle(dialog.item)}`)
          }
          onGone={gone}
        />
      )}
    </section>
  );
}
