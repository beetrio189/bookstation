import { NoteConfirmDialog } from "@/components/admin/note-confirm-dialog";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/plans";
import type { PublisherSurveyItem } from "@/lib/surveys";

// Figma "NXB / Khảo sát / Xác nhận xóa": nói rõ mất bao nhiêu câu hỏi, câu trả lời
export function DeleteSurveyDialog({
  survey,
  onClose,
  onDone,
  onGone,
}: {
  survey: Pick<PublisherSurveyItem, "id" | "title" | "answerCount"> & {
    questionCount: number;
  };
  onClose: () => void;
  onDone: () => void;
  onGone: () => void;
}) {
  const answers =
    survey.answerCount > 0
      ? ` và toàn bộ câu trả lời của ${formatNumber(survey.answerCount)} độc giả`
      : "";

  return (
    <NoteConfirmDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={`Xóa khảo sát "${survey.title}"?`}
      description={`Khảo sát, ${formatNumber(survey.questionCount)} câu hỏi${answers} sẽ bị xóa. Không thể khôi phục.`}
      placeholder="VD: Khảo sát tạo nhầm"
      confirmLabel="Xóa khảo sát"
      kind="danger"
      noteOptional
      submit={(note) =>
        api(`/publisher/surveys/${survey.id}`, {
          method: "DELETE",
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
