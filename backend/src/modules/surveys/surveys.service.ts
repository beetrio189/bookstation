import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { isUniqueViolation } from '../../utils/database-errors';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { SurveyStatus } from '../../utils/enums/survey-status.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { Publisher } from '../publishers/entities/publisher.entity';
import { OpenSurveysQuery } from './dto/open-surveys.query';
import { SurveyAnswersDto } from './dto/survey-answers.dto';
import { SurveyAnswer } from './entities/survey-answer.entity';
import {
  SurveyQuestion,
  SurveyQuestionType,
} from './entities/survey-question.entity';
import { Survey } from './entities/survey.entity';

// Trang chủ dùng trang đầu, chỉ hiện 3
const PAGE_SIZE = 10;

export interface OpenSurveys {
  items: {
    id: string;
    title: string;
    description: string | null;
    startsAt: Date;
    endsAt: Date;
    publisher: {
      id: string;
      name: string;
      slug: string;
      logoPublicId: string | null;
    };
  }[];
  next?: { afterEndsAt: string; afterId: string };
}

export interface ReaderSurveyDetail {
  id: string;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  state: 'running' | 'ended';
  publisher: {
    id: string;
    name: string;
    slug: string;
    logoPublicId: string | null;
  };
  questions?: {
    id: string;
    question: string;
    questionType: SurveyQuestionType;
    options: string[] | null;
  }[];
}

export interface SurveyBallot {
  isAnonymous: boolean;
  submittedAt: Date;
  answers: { questionId: string; answer: string }[];
}

export interface MySurveyAnswers {
  isAnonymous?: boolean;
  submittedAt?: Date;
  answers?: { questionId: string; answer: string }[];
}

@Injectable()
export class SurveysService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Khảo sát đang mở cho độc giả (công khai): không bị ẩn, starts_at ≤ now() < ends_at,
   * NXB không bị đình chỉ (NXB bị khóa vẫn hiện). Sắp hết hạn trước, mỗi lần 10.
   * Có publisherId thì chỉ lấy của NXB đó (index surveys(publisher_id)); id lạ → rỗng.
   * Cursor ends_at lấy dạng chữ từ DB cho đủ micro giây (Date của JS chỉ tới mili giây).
   */
  async listOpen(params: OpenSurveysQuery): Promise<OpenSurveys> {
    const query = this.dataSource.manager
      .createQueryBuilder(Survey, 's')
      .select('s.id', 'id')
      .addSelect('s.title', 'title')
      .addSelect('left(s.description, 300)', 'description')
      .addSelect('s.starts_at', 'startsAt')
      .addSelect('s.ends_at', 'endsAt')
      .addSelect(
        `to_char(s.ends_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        'endsAtCursor',
      )
      .addSelect('p.id', 'publisherId')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('p.slug', 'publisherSlug')
      .addSelect('p.logo_public_id', 'publisherLogoPublicId')
      .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
      .where('s.survey_status = :surveyStatus', {
        surveyStatus: SurveyStatus.ACTIVE,
      })
      .andWhere('s.starts_at <= now()')
      .andWhere('s.ends_at > now()')
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .orderBy('s.ends_at', 'ASC')
      .addOrderBy('s.id', 'ASC')
      .limit(PAGE_SIZE + 1);

    if (params.publisherId) {
      query.andWhere('s.publisher_id = :publisherId', {
        publisherId: params.publisherId,
      });
    }

    if (params.afterEndsAt && params.afterId) {
      query.andWhere(
        '(s.ends_at, s.id) > (CAST(:afterEndsAt AS timestamptz), CAST(:afterId AS uuid))',
        { afterEndsAt: params.afterEndsAt, afterId: params.afterId },
      );
    }

    const surveys = await query.getRawMany<{
      id: string;
      title: string;
      description: string | null;
      startsAt: Date;
      endsAt: Date;
      endsAtCursor: string;
      publisherId: string;
      publisherName: string;
      publisherSlug: string;
      publisherLogoPublicId: string | null;
    }>();

    const page = surveys.slice(0, PAGE_SIZE);
    const result: OpenSurveys = {
      items: page.map((survey) => ({
        id: survey.id,
        title: survey.title,
        description: survey.description,
        startsAt: survey.startsAt,
        endsAt: survey.endsAt,
        publisher: {
          id: survey.publisherId,
          name: survey.publisherName,
          slug: survey.publisherSlug,
          logoPublicId: survey.publisherLogoPublicId,
        },
      })),
    };

    if (surveys.length > PAGE_SIZE) {
      const last = page[page.length - 1];
      result.next = { afterEndsAt: last.endsAtCursor, afterId: last.id };
    }

    return result;
  }

  /**
   * Chi tiết khảo sát cho độc giả (công khai). Không có, bị ẩn, chưa bắt đầu hoặc NXB
   * bị đình chỉ → 404 chung (NXB bị khóa vẫn hiện). Đang chạy thì kèm câu hỏi theo
   * position; đã kết thúc chỉ trả thông tin chung, không câu hỏi.
   */
  async findOne(id: string): Promise<ReaderSurveyDetail> {
    const survey = await this.dataSource.manager
      .createQueryBuilder(Survey, 's')
      .select('s.id', 'id')
      .addSelect('s.title', 'title')
      .addSelect('s.description', 'description')
      .addSelect('s.starts_at', 'startsAt')
      .addSelect('s.ends_at', 'endsAt')
      .addSelect(
        `CASE WHEN now() < s.ends_at THEN 'running' ELSE 'ended' END`,
        'state',
      )
      .addSelect('p.id', 'publisherId')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('p.slug', 'publisherSlug')
      .addSelect('p.logo_public_id', 'publisherLogoPublicId')
      .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
      .where('s.id = :id', { id })
      .andWhere('s.survey_status = :surveyStatus', {
        surveyStatus: SurveyStatus.ACTIVE,
      })
      .andWhere('s.starts_at <= now()')
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .getRawOne<{
        id: string;
        title: string;
        description: string | null;
        startsAt: Date;
        endsAt: Date;
        state: 'running' | 'ended';
        publisherId: string;
        publisherName: string;
        publisherSlug: string;
        publisherLogoPublicId: string | null;
      }>();

    if (!survey) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const result: ReaderSurveyDetail = {
      id: survey.id,
      title: survey.title,
      description: survey.description,
      startsAt: survey.startsAt,
      endsAt: survey.endsAt,
      state: survey.state,
      publisher: {
        id: survey.publisherId,
        name: survey.publisherName,
        slug: survey.publisherSlug,
        logoPublicId: survey.publisherLogoPublicId,
      },
    };

    if (survey.state === 'running') {
      result.questions = await this.dataSource.manager
        .createQueryBuilder(SurveyQuestion, 'q')
        .select('q.id', 'id')
        .addSelect('q.question', 'question')
        .addSelect('q.question_type', 'questionType')
        .addSelect('q.options', 'options')
        .where('q.survey_id = :id', { id })
        .orderBy('q.position', 'ASC')
        .getRawMany<NonNullable<ReaderSurveyDetail['questions']>[number]>();
    }

    return result;
  }

  /**
   * Phiếu của chính độc giả, để điền sẵn vào form. Khảo sát không xem được (như
   * GET /surveys/:id) → 404; đã kết thúc → {} (không xem lại phiếu sau khi hết hạn).
   * Chỉ trả câu trả lời của câu hỏi hiện tại, theo position; chữ trả nguyên, FE tự bỏ
   * lựa chọn không còn trong câu. Một dòng ẩn danh là cả phiếu ẩn danh; giờ gửi là
   * created_at sớm nhất.
   */
  async findMine(userId: string, id: string): Promise<MySurveyAnswers> {
    const survey = await this.dataSource.manager
      .createQueryBuilder(Survey, 's')
      .select('now() < s.ends_at', 'isRunning')
      .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
      .where('s.id = :id', { id })
      .andWhere('s.survey_status = :surveyStatus', {
        surveyStatus: SurveyStatus.ACTIVE,
      })
      .andWhere('s.starts_at <= now()')
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .getRawOne<{ isRunning: boolean }>();

    if (!survey) {
      throw new AppException(ERRORS.NOT_FOUND);
    }
    if (!survey.isRunning) {
      return {};
    }

    const rows = await this.dataSource.manager
      .createQueryBuilder(SurveyAnswer, 'a')
      .select('a.question_id', 'questionId')
      .addSelect('a.answer', 'answer')
      .addSelect('a.is_anonymous', 'isAnonymous')
      .addSelect('a.created_at', 'createdAt')
      .innerJoin(SurveyQuestion, 'q', 'q.id = a.question_id')
      .where('q.survey_id = :id', { id })
      .andWhere('a.user_id = :userId', { userId })
      .orderBy('q.position', 'ASC')
      .getRawMany<{
        questionId: string;
        answer: string;
        isAnonymous: boolean;
        createdAt: Date;
      }>();

    if (rows.length === 0) {
      return {};
    }

    return {
      isAnonymous: rows.some((row) => row.isAnonymous),
      submittedAt: rows.reduce(
        (min, row) => (row.createdAt < min ? row.createdAt : min),
        rows[0].createdAt,
      ),
      answers: rows.map((row) => ({
        questionId: row.questionId,
        answer: row.answer,
      })),
    };
  }

  /**
   * Gửi phiếu lần đầu (sửa thì PUT). Khóa FOR SHARE dòng khảo sát: các phiếu gửi cùng lúc
   * không chờ nhau, nhưng chờ BTV sửa xong (FOR UPDATE) nên luôn so với bộ câu hỏi hoàn
   * chỉnh. Khảo sát không xem được như GET /surveys/:id → 404; đã kết thúc → 409.
   * Phải trả lời đủ mọi câu hỏi hiện tại, câu chọn đúng chữ một lựa chọn; lệch → 409
   * OUTDATED (FE tải lại khảo sát). Mỗi câu một dòng, chép cờ ẩn danh vào mọi dòng.
   */
  async create(
    userId: string,
    id: string,
    dto: SurveyAnswersDto,
  ): Promise<Record<string, never>> {
    try {
      await this.dataSource.transaction(async (manager) => {
        const survey = await manager
          .createQueryBuilder(Survey, 's')
          .select('now() < s.ends_at', 'isRunning')
          .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
          .where('s.id = :id', { id })
          .andWhere('s.survey_status = :surveyStatus', {
            surveyStatus: SurveyStatus.ACTIVE,
          })
          .andWhere('s.starts_at <= now()')
          .andWhere('p.status = :publisherStatus', {
            publisherStatus: PublisherStatus.ACTIVE,
          })
          .setLock('pessimistic_read', undefined, ['s'])
          .getRawOne<{ isRunning: boolean }>();

        if (!survey) {
          throw new AppException(ERRORS.NOT_FOUND);
        }
        if (!survey.isRunning) {
          throw new AppException(ERRORS.SURVEY_ENDED);
        }

        const answered = await manager
          .createQueryBuilder(SurveyAnswer, 'a')
          .innerJoin(SurveyQuestion, 'q', 'q.id = a.question_id')
          .where('q.survey_id = :id', { id })
          .andWhere('a.user_id = :userId', { userId })
          .getExists();

        if (answered) {
          throw new AppException(ERRORS.SURVEY_ALREADY_ANSWERED);
        }

        const questions = await manager.find(SurveyQuestion, {
          select: { id: true, questionType: true, options: true },
          where: { surveyId: id },
        });
        const answerOf = new Map(
          dto.answers.map((item) => [item.questionId, item.answer]),
        );
        const matches =
          dto.answers.length === questions.length &&
          questions.every((question) => {
            const answer = answerOf.get(question.id);

            return (
              answer !== undefined &&
              (question.questionType !== SurveyQuestionType.MULTIPLE_CHOICE ||
                (question.options ?? []).includes(answer))
            );
          });

        if (!matches) {
          throw new AppException(ERRORS.SURVEY_ANSWERS_OUTDATED);
        }

        await manager.insert(
          SurveyAnswer,
          dto.answers.map((item) => ({
            questionId: item.questionId,
            userId,
            isAnonymous: dto.isAnonymous,
            answer: item.answer,
          })),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ERRORS.SURVEY_ALREADY_ANSWERED);
      }
      throw error;
    }

    return {};
  }

  /**
   * Sửa phiếu của mình (gửi lần đầu thì POST). Khóa và kiểm tra khảo sát, câu hỏi y như
   * POST; chưa có phiếu → 404. Upsert theo (question_id, user_id): dòng cũ giữ id và
   * created_at (phiếu không đổi chỗ, "Gửi lúc" không đổi), chỉ ghi khi chữ hoặc cờ ẩn
   * danh khác; câu thêm sau khi gửi thì chèn mới. Trả phiếu sau khi sửa (kể cả không đổi gì).
   */
  async update(
    userId: string,
    id: string,
    dto: SurveyAnswersDto,
  ): Promise<SurveyBallot> {
    return this.dataSource.transaction(async (manager) => {
      const survey = await manager
        .createQueryBuilder(Survey, 's')
        .select('now() < s.ends_at', 'isRunning')
        .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
        .where('s.id = :id', { id })
        .andWhere('s.survey_status = :surveyStatus', {
          surveyStatus: SurveyStatus.ACTIVE,
        })
        .andWhere('s.starts_at <= now()')
        .andWhere('p.status = :publisherStatus', {
          publisherStatus: PublisherStatus.ACTIVE,
        })
        .setLock('pessimistic_read', undefined, ['s'])
        .getRawOne<{ isRunning: boolean }>();

      if (!survey) {
        throw new AppException(ERRORS.NOT_FOUND);
      }
      if (!survey.isRunning) {
        throw new AppException(ERRORS.SURVEY_ENDED);
      }

      const answered = await manager
        .createQueryBuilder(SurveyAnswer, 'a')
        .innerJoin(SurveyQuestion, 'q', 'q.id = a.question_id')
        .where('q.survey_id = :id', { id })
        .andWhere('a.user_id = :userId', { userId })
        .getExists();

      if (!answered) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      const questions = await manager.find(SurveyQuestion, {
        select: { id: true, questionType: true, options: true },
        where: { surveyId: id },
      });
      const answerOf = new Map(
        dto.answers.map((item) => [item.questionId, item.answer]),
      );
      const matches =
        dto.answers.length === questions.length &&
        questions.every((question) => {
          const answer = answerOf.get(question.id);

          return (
            answer !== undefined &&
            (question.questionType !== SurveyQuestionType.MULTIPLE_CHOICE ||
              (question.options ?? []).includes(answer))
          );
        });

      if (!matches) {
        throw new AppException(ERRORS.SURVEY_ANSWERS_OUTDATED);
      }

      await manager
        .createQueryBuilder()
        .insert()
        .into(SurveyAnswer)
        .values(
          dto.answers.map((item) => ({
            questionId: item.questionId,
            userId,
            isAnonymous: dto.isAnonymous,
            answer: item.answer,
          })),
        )
        .orUpdate(['answer', 'is_anonymous'], ['question_id', 'user_id'], {
          skipUpdateIfNoValuesChanged: true,
        })
        .execute();

      const rows = await manager
        .createQueryBuilder(SurveyAnswer, 'a')
        .select('a.question_id', 'questionId')
        .addSelect('a.answer', 'answer')
        .addSelect('a.is_anonymous', 'isAnonymous')
        .addSelect('a.created_at', 'createdAt')
        .innerJoin(SurveyQuestion, 'q', 'q.id = a.question_id')
        .where('q.survey_id = :id', { id })
        .andWhere('a.user_id = :userId', { userId })
        .orderBy('q.position', 'ASC')
        .getRawMany<{
          questionId: string;
          answer: string;
          isAnonymous: boolean;
          createdAt: Date;
        }>();

      return {
        isAnonymous: rows.some((row) => row.isAnonymous),
        submittedAt: rows.reduce(
          (min, row) => (row.createdAt < min ? row.createdAt : min),
          rows[0].createdAt,
        ),
        answers: rows.map((row) => ({
          questionId: row.questionId,
          answer: row.answer,
        })),
      };
    });
  }
}
