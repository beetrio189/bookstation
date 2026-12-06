import { Link } from "@tanstack/react-router";

export function SurveyLoading() {
  return (
    <p className="mt-7 text-lg font-medium text-foreground/50">Đang tải...</p>
  );
}

export function SurveyNotFound() {
  return (
    <div className="mt-7 flex flex-col items-start gap-3">
      <p className="text-lg font-medium">Không tìm thấy khảo sát này.</p>
      <Link
        to="/publisher/surveys"
        className="text-base font-bold text-primary hover:underline"
      >
        Quay lại danh sách
      </Link>
    </div>
  );
}
