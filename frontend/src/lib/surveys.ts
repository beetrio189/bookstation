import { formatDateTime } from "@/lib/moderators";

export type SurveyState = "upcoming" | "running" | "ended";
export type SurveyStatus = "active" | "hidden";
export type QuestionType = "multiple_choice" | "paragraph";

// Khớp GET /api/publisher/surveys
export interface PublisherSurveyItem {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  // hidden: biên tập viên đã ẩn, độc giả không thấy
  status: SurveyStatus;
  // Tính theo giờ server lúc gọi
  state: SurveyState;
  questionCount: number;
  // Số người đã trả lời
  answerCount: number;
  createdAt: string;
}

export interface PublisherSurveyPage {
  items: PublisherSurveyItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SurveyQuestion {
  id: string;
  question: string;
  questionType: QuestionType;
  // Câu tự luận không có
  options?: string[];
}

// Khớp GET /api/publisher/surveys/:id (backend bỏ trường null)
export interface PublisherSurveyDetail extends Omit<
  PublisherSurveyItem,
  "questionCount"
> {
  description?: string;
  questions: SurveyQuestion[];
  updatedAt: string;
}

// Khớp GET /api/publisher/surveys/:id/questions/:questionId/results
export type QuestionResults =
  | {
      questionType: "multiple_choice";
      answeredCount: number;
      // Lựa chọn hiện tại theo thứ tự trong đề, rồi chữ cũ theo bảng chữ cái
      choices: { answer: string; count: number }[];
    }
  | {
      questionType: "paragraph";
      answeredCount: number;
      answers: { id: string; answer: string }[];
      next?: { afterId: string };
    };

// Khớp GET /api/publisher/surveys/:id/answers?offset=
export interface SurveyResponseAt {
  total: number;
  offset: number;
  response?: {
    // Không có khi phiếu ẩn danh
    user?: { id: string; name: string; avatarPublicId?: string };
    submittedAt: string;
    answers: {
      questionId: string;
      question: string;
      questionType: QuestionType;
      // Không có: câu được thêm sau khi độc giả gửi phiếu
      answer?: string;
    }[];
  };
}

// Khớp backend/src/modules/publishers/dto/survey.dto.ts
export const SURVEY_TITLE_MAX_LENGTH = 255;
export const SURVEY_DESCRIPTION_MAX_LENGTH = 2000;
export const QUESTION_MAX_LENGTH = 500;
export const OPTION_MAX_LENGTH = 200;
export const QUESTIONS_MAX = 20;
export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 10;
export const PARAGRAPH_ANSWER_MAX_LENGTH = 2000;

// Mã lỗi backend (backend/src/utils/errors/errors.ts)
export const SURVEY_ERROR_CODES = {
  START_IN_PAST: 6000,
  END_BEFORE_START: 6001,
  QUESTION_NOT_FOUND: 6004,
  END_IN_PAST: 6005,
} as const;

export const SURVEY_STATES: {
  value: SurveyState;
  label: string;
  // Màu chấm trạng thái
  dot: string;
}[] = [
  { value: "upcoming", label: "Sắp tới", dot: "bg-[#009fff]" },
  { value: "running", label: "Đang chạy", dot: "bg-[#21a659]" },
  { value: "ended", label: "Đã kết thúc", dot: "bg-foreground/40" },
];

export const stateOf = (state: SurveyState) =>
  SURVEY_STATES.find((item) => item.value === state) ?? SURVEY_STATES[2];

export const QUESTION_TYPES: { value: QuestionType; label: string }[] = [
  { value: "multiple_choice", label: "Trắc nghiệm" },
  { value: "paragraph", label: "Tự luận" },
];

// "01/12/2026 – 31/12/2026" (theo giờ Việt Nam)
export const periodDates = (startsAt: string, endsAt: string) =>
  `${formatDateTime(startsAt).split(" ")[0]} – ${formatDateTime(endsAt).split(" ")[0]}`;

export const periodFull = (startsAt: string, endsAt: string) =>
  `${formatDateTime(startsAt)} – ${formatDateTime(endsAt)}`;
