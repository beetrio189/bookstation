import { useState } from "react";
import { toast } from "sonner";
import { actionButton, AppDialog } from "@/components/app-dialog";
import { Button } from "@/components/ui/button";
import { ApiError, isSystemError } from "@/lib/api";
import { deleteBannedWord, type BannedWordItem } from "@/lib/banned-words";

// Figma "Từ ngữ cấm / Xác nhận xóa"
export function DeleteBannedWordDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: BannedWordItem;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [isDeleting, setIsDeleting] = useState(false);

  const remove = () => {
    setIsDeleting(true);

    deleteBannedWord(item.id)
      .then(onDeleted)
      .catch((error) => {
        // KDV khác vừa xóa: coi như xóa xong
        if (error instanceof ApiError && error.status === 404) {
          onDeleted();
          return;
        }
        if (error instanceof ApiError && !isSystemError(error.status)) {
          toast.error(error.message);
        }
        setIsDeleting(false);
      });
  };

  return (
    <AppDialog
      open
      onOpenChange={(open) => !open && !isDeleting && onClose()}
      width={560}
      title={<span className="wrap-anywhere">Xóa từ "{item.word}"?</span>}
      description="Lời bình mới có từ này sẽ không bị chặn nữa."
    >
      <div className="flex justify-end gap-3">
        <Button
          type="button"
          className={actionButton("secondary")}
          disabled={isDeleting}
          onClick={onClose}
        >
          Hủy
        </Button>
        <Button
          type="button"
          className={actionButton("danger")}
          disabled={isDeleting}
          onClick={remove}
        >
          {isDeleting ? "Đang xóa…" : "Xóa từ"}
        </Button>
      </div>
    </AppDialog>
  );
}
