import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { api } from "@/lib/api";
import type { PublisherBookItem } from "@/lib/books";

// Figma "NXB / Sách / Xác nhận ẩn" và "Xác nhận hiện lại": theo trạng thái hiện tại của sách
export function BookVisibilityDialog({
  book,
  onClose,
  onDone,
  onGone,
}: {
  book: Pick<PublisherBookItem, "id" | "title" | "status">;
  onClose: () => void;
  onDone: () => void;
  onGone: () => void;
}) {
  const isHidden = book.status === "hidden";

  return (
    <NoteConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        isHidden ? `Hiện lại sách "${book.title}"?` : `Ẩn sách "${book.title}"?`
      }
      description={
        isHidden
          ? "Độc giả sẽ xem lại được sách này và các đánh giá của nó."
          : "Độc giả sẽ không xem được sách này và các đánh giá của nó. Sách vẫn tính vào giới hạn của gói. Có thể hiện lại bất cứ lúc nào."
      }
      placeholder={
        isHidden ? "VD: Đã sửa xong nội dung" : "VD: Sách cần sửa lại nội dung"
      }
      confirmLabel={isHidden ? "Hiện lại" : "Ẩn sách"}
      noteOptional
      submit={(note) =>
        api(`/publisher/books/${book.id}/${isHidden ? "unhide" : "hide"}`, {
          method: "POST",
          auth: true,
          silent: true,
          body: { ...(note && { note }) },
        })
      }
      onDone={onDone}
      onGone={onGone}
    />
  );
}
