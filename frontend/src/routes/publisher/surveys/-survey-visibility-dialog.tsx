import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { api } from "@/lib/api";
import type { PublisherSurveyItem } from "@/lib/surveys";

// Figma "NXB / Khảo sát / Xác nhận ẩn" và "Xác nhận hiện lại"
export function SurveyVisibilityDialog({
  survey,
  onClose,
  onDone,
  onGone,
}: {
  survey: Pick<PublisherSurveyItem, "id" | "title" | "status">;
  onClose: () => void;
  onDone: () => void;
  onGone: () => void;
}) {
  const isHidden = survey.status === "hidden";

  return (
    <NoteConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={
        isHidden
          ? `Hiện lại khảo sát "${survey.title}"?`
          : `Ẩn khảo sát "${survey.title}"?`
      }
      description={
        isHidden
          ? "Độc giả sẽ xem và trả lời được khảo sát này khi đang trong thời gian chạy."
          : "Độc giả sẽ không xem và không trả lời được khảo sát này. Bạn vẫn xem được kết quả và có thể hiện lại bất cứ lúc nào."
      }
      placeholder={
        isHidden ? "VD: Đã sửa xong câu hỏi" : "VD: Cần sửa lại câu hỏi"
      }
      confirmLabel={isHidden ? "Hiện lại" : "Ẩn khảo sát"}
      noteOptional
      submit={(note) =>
        api(`/publisher/surveys/${survey.id}/${isHidden ? "unhide" : "hide"}`, {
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
