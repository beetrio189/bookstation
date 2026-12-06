import { api } from "@/lib/api";
import { imageUrl } from "@/lib/cloudinary";
import type { PublisherSummary } from "@/lib/reader";
import type { QuestionType } from "@/lib/surveys";

// Khảo sát phía độc giả (/surveys/:id, tab Khảo sát ở trang cá nhân). BE bỏ trường null.

// Khớp ERRORS của backend
export const READER_SURVEY_ERROR_CODES = {
  SURVEY_ENDED: 6006,
  SURVEY_ALREADY_ANSWERED: 6007,
  SURVEY_ANSWERS_OUTDATED: 6008,
} as const;

// Giới hạn ký tự câu tự luận (khớp SurveyAnswerDto)
export const PARAGRAPH_MAX = 2000;

export interface ReaderSurveyQuestion {
  id: string;
  question: string;
  questionType: QuestionType;
  // Câu tự luận không có
  options?: string[];
}

export interface ReaderSurvey {
  id: string;
  title: string;
  description?: string;
  startsAt: string;
  endsAt: string;
  state: "running" | "ended";
  publisher: Pick<
    PublisherSummary,
    "id" | "slug" | "publisherName" | "logoUrl"
  >;
  // Khảo sát đã kết thúc không có câu hỏi (như Google Forms đã đóng)
  questions?: ReaderSurveyQuestion[];
}

interface PublisherResponse {
  id: string;
  slug: string;
  name: string;
  logoPublicId?: string;
}

const toPublisher = (publisher: PublisherResponse) => ({
  id: publisher.id,
  slug: publisher.slug,
  publisherName: publisher.name,
  logoUrl: imageUrl(publisher.logoPublicId, "logoSmall"),
});

/**
 * Chi tiết khảo sát (công khai). Không có, bị ẩn, chưa bắt đầu hoặc NXB bị đình chỉ
 * → ApiError 404. BE trả no-cache + ETag nên câu hỏi luôn mới nhất.
 */
export async function fetchReaderSurvey(id: string): Promise<ReaderSurvey> {
  const { publisher, ...survey } = await api<
    Omit<ReaderSurvey, "publisher"> & { publisher: PublisherResponse }
  >(`/surveys/${id}`);

  return { ...survey, publisher: toPublisher(publisher) };
}

export interface SurveyBallot {
  isAnonymous: boolean;
  submittedAt: string;
  answers: { questionId: string; answer: string }[];
}

/**
 * Phiếu của mình (chỉ độc giả). Chưa gửi hoặc khảo sát đã kết thúc → null.
 * Chữ trả nguyên: câu chọn có chữ không còn trong lựa chọn thì nơi gọi tự bỏ.
 */
export async function fetchMyBallot(id: string): Promise<SurveyBallot | null> {
  const ballot = await api<Partial<SurveyBallot>>(`/surveys/${id}/answers/me`, {
    auth: true,
  });

  return ballot.answers ? (ballot as SurveyBallot) : null;
}

export interface BallotBody {
  isAnonymous: boolean;
  answers: { questionId: string; answer: string }[];
}

// Gửi phiếu lần đầu (POST) hoặc sửa phiếu đã gửi (PUT)
export const saveBallot = (id: string, body: BallotBody, isUpdate: boolean) =>
  isUpdate
    ? api<SurveyBallot>(`/surveys/${id}/answers/me`, {
        method: "PUT",
        body,
        auth: true,
      })
    : api(`/surveys/${id}/answers`, { method: "POST", body, auth: true });

export interface AnsweredSurvey {
  id: string;
  title: string;
  state: "running" | "ended";
  endsAt: string;
  submittedAt: string;
  isAnonymous: boolean;
  publisher: Pick<
    PublisherSummary,
    "id" | "slug" | "publisherName" | "logoUrl"
  >;
}

// Vị trí khảo sát cuối trang trước (giờ gửi đủ micro giây, id), BE trả ở `next`
export interface AnsweredSurveysPosition {
  afterSubmittedAt: string;
  afterId: string;
}

/** Khảo sát mình đã trả lời (chỉ chính mình), mới gửi trước, mỗi lần 10 */
export async function fetchAnsweredSurveys(
  after?: AnsweredSurveysPosition,
): Promise<{ surveys: AnsweredSurvey[]; next?: AnsweredSurveysPosition }> {
  const query = after ? `?${new URLSearchParams({ ...after }).toString()}` : "";
  const { items, next } = await api<{
    items: (Omit<AnsweredSurvey, "publisher"> & {
      publisher: PublisherResponse;
    })[];
    next?: AnsweredSurveysPosition;
  }>(`/users/me/surveys${query}`, { auth: true });

  return {
    surveys: items.map(({ publisher, ...survey }) => ({
      ...survey,
      publisher: toPublisher(publisher),
    })),
    next,
  };
}
