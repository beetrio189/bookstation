import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { SurveyStatus } from '../../utils/enums/survey-status.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { escapeLike } from '../../utils/escape-like';
import type { AuthUser } from '../../utils/types/auth-user';
import { writeSystemLog } from '../admin/write-system-log';
import {
  SurveyQuestion,
  SurveyQuestionType,
} from '../surveys/entities/survey-question.entity';
import { SurveyAnswer } from '../surveys/entities/survey-answer.entity';
import { Survey } from '../surveys/entities/survey.entity';
import { User } from '../users/entities/user.entity';
import {
  ListPublisherSurveysQuery,
  SurveyState,
} from './dto/list-publisher-surveys.query';
import { QuestionResultsQuery } from './dto/question-results.query';
import { SurveyResponsesQuery } from './dto/survey-responses.query';
import { SurveyDto, UpdateSurveyDto } from './dto/survey.dto';
import { findPublisherId } from './find-publisher-id';

const START_GRACE_MS = 5 * 60 * 1000;
const PARAGRAPH_PAGE_SIZE = 20;

export interface SurveyCreated {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  createdAt: Date;
}

export interface PublisherSurveyItem {
  id: string;
  title: string;
  startsAt: Date;
  endsAt: Date;
  status: SurveyStatus;
  state: SurveyState;
  questionCount: number;
  answerCount: number;
  createdAt: Date;
}

export interface PublisherSurveyQuestion {
  id: string;
  question: string;
  questionType: SurveyQuestionType;
  options: string[] | null;
}

export interface PublisherSurveyDetail {
  id: string;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  status: SurveyStatus;
  state: SurveyState;
  questions: PublisherSurveyQuestion[];
  answerCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type QuestionResults =
  | {
      questionType: SurveyQuestionType.MULTIPLE_CHOICE;
      answeredCount: number;
      choices: { answer: string; count: number }[];
    }
  | {
      questionType: SurveyQuestionType.PARAGRAPH;
      answeredCount: number;
      answers: { id: string; answer: string }[];
      next?: { afterId: string };
    };

export interface SurveyResponseAt {
  total: number;
  offset: number;
  response?: {
    user?: { id: string; name: string; avatarPublicId: string | null };
    submittedAt: Date;
    answers: {
      questionId: string;
      question: string;
      questionType: SurveyQuestionType;
      answer: string | null;
    }[];
  };
}

export interface PublisherSurveyPage {
  items: PublisherSurveyItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

const STATE_SQL = `CASE
  WHEN now() < survey.starts_at THEN 'upcoming'
  WHEN now() < survey.ends_at THEN 'running'
  ELSE 'ended'
END`;

@Injectable()
export class PublisherSurveysService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Khảo sát của NXB người gọi (chủ NXB hoặc biên tập viên), mới tạo trước.
   * q tìm trong tiêu đề, không phân biệt hoa thường và dấu; state lọc theo giờ hiện tại.
   */
  async list(
    user: AuthUser,
    params: ListPublisherSurveysQuery,
  ): Promise<PublisherSurveyPage> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      user.role === RoleCode.PUBLISHER,
    );

    const query = this.dataSource.manager
      .createQueryBuilder(Survey, 'survey')
      .select('survey.id', 'id')
      .addSelect('survey.title', 'title')
      .addSelect('survey.starts_at', 'startsAt')
      .addSelect('survey.ends_at', 'endsAt')
      .addSelect('survey.survey_status', 'status')
      .addSelect(STATE_SQL, 'state')
      .addSelect(
        '(SELECT COUNT(*)::int FROM survey_questions sq WHERE sq.survey_id = survey.id)',
        'questionCount',
      )
      .addSelect(
        '(SELECT COUNT(DISTINCT sa.user_id)::int FROM survey_answers sa JOIN survey_questions sq ON sq.id = sa.question_id WHERE sq.survey_id = survey.id)',
        'answerCount',
      )
      .addSelect('survey.created_at', 'createdAt')
      .where('survey.publisher_id = :publisherId', { publisherId });

    if (params.q) {
      query.andWhere(
        "f_unaccent(lower(survey.title)) LIKE '%' || f_unaccent(lower(:like)) || '%'",
        { like: escapeLike(params.q) },
      );
    }

    if (params.state) {
      query.andWhere(`${STATE_SQL} = :state`, { state: params.state });
    }

    const total = await query.clone().getCount();
    const items = await query
      .orderBy('survey.created_at', 'DESC')
      .addOrderBy('survey.id', 'DESC')
      .offset((params.page - 1) * params.limit)
      .limit(params.limit)
      .getRawMany<PublisherSurveyItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  /**
   * Chi tiết để xem và mở form sửa: câu hỏi kèm id (sửa thì gửi lại id câu cũ).
   * Khảo sát không có hoặc của NXB khác → 404.
   */
  async findOne(user: AuthUser, id: string): Promise<PublisherSurveyDetail> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      user.role === RoleCode.PUBLISHER,
    );

    return this.detail(publisherId, id);
  }

  /**
   * Kết quả một câu hỏi (tab Tóm tắt), tính theo loại câu hiện tại. Khảo sát ẩn vẫn xem được.
   * - Câu chọn: số câu trả lời của từng chữ. Lựa chọn hiện tại đứng trước theo thứ tự
   *   trong đề (kể cả 0 phiếu); chữ cũ (lựa chọn đã sửa / xóa) đứng cuối theo bảng chữ cái.
   * - Câu tự luận: 20 câu mỗi lần, cũ trước (id tăng), không có tên người trả lời.
   * Câu không thuộc khảo sát của NXB này (hoặc đã bị xóa) → 404.
   */
  async questionResults(
    user: AuthUser,
    id: string,
    questionId: string,
    params: QuestionResultsQuery,
  ): Promise<QuestionResults> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      user.role === RoleCode.PUBLISHER,
    );

    const question = await this.dataSource.manager
      .createQueryBuilder(SurveyQuestion, 'question')
      .innerJoin(Survey, 'survey', 'survey.id = question.survey_id')
      .select('question.question_type', 'questionType')
      .addSelect('question.options', 'options')
      .where('question.id = :questionId', { questionId })
      .andWhere('survey.id = :id', { id })
      .andWhere('survey.publisher_id = :publisherId', { publisherId })
      .getRawOne<Pick<SurveyQuestion, 'questionType' | 'options'>>();

    if (!question) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const answeredCount = await this.dataSource.manager.countBy(SurveyAnswer, {
      questionId,
    });

    if (question.questionType === SurveyQuestionType.MULTIPLE_CHOICE) {
      const rows = await this.dataSource.manager
        .createQueryBuilder(SurveyAnswer, 'answer')
        .select('answer.answer', 'answer')
        .addSelect('COUNT(*)::int', 'count')
        .where('answer.question_id = :questionId', { questionId })
        .groupBy('answer.answer')
        .getRawMany<{ answer: string; count: number }>();

      const counts = new Map(rows.map((row) => [row.answer, row.count]));
      const options = question.options ?? [];

      return {
        questionType: SurveyQuestionType.MULTIPLE_CHOICE,
        answeredCount,
        choices: [
          ...options.map((option) => ({
            answer: option,
            count: counts.get(option) ?? 0,
          })),
          ...rows
            .filter((row) => !options.includes(row.answer))
            .sort((a, b) => a.answer.localeCompare(b.answer, 'vi'))
            .map((row) => ({ answer: row.answer, count: row.count })),
        ],
      };
    }

    const query = this.dataSource.manager
      .createQueryBuilder(SurveyAnswer, 'answer')
      .select('answer.id', 'id')
      .addSelect('answer.answer', 'answer')
      .where('answer.question_id = :questionId', { questionId });

    if (params.afterId !== undefined) {
      query.andWhere('answer.id > :afterId', { afterId: params.afterId });
    }

    const page = await query
      .orderBy('answer.id', 'ASC')
      .limit(PARAGRAPH_PAGE_SIZE + 1)
      .getRawMany<{ id: string; answer: string }>();
    const answers = page.slice(0, PARAGRAPH_PAGE_SIZE);

    return {
      questionType: SurveyQuestionType.PARAGRAPH,
      answeredCount,
      answers,
      ...(page.length > PARAGRAPH_PAGE_SIZE && {
        next: { afterId: answers[answers.length - 1].id },
      }),
    };
  }

  /**
   * Tab Cá nhân: phiếu thứ offset (từ 0, gửi sớm nhất trước) kèm tổng số phiếu.
   * Không có bảng phiếu: phiếu = các câu trả lời của 1 người, lúc gửi = MIN(created_at),
   * ẩn danh nếu có ít nhất 1 dòng ẩn danh. Mỗi lần gọi đều gom lại theo người (cách A).
   */
  async responseAt(
    user: AuthUser,
    id: string,
    params: SurveyResponsesQuery,
  ): Promise<SurveyResponseAt> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      user.role === RoleCode.PUBLISHER,
    );

    if (
      !(await this.dataSource.manager.existsBy(Survey, { id, publisherId }))
    ) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const counted = await this.dataSource.manager
      .createQueryBuilder(SurveyAnswer, 'answer')
      .innerJoin(SurveyQuestion, 'question', 'question.id = answer.question_id')
      .select('COUNT(DISTINCT answer.user_id)::int', 'total')
      .where('question.survey_id = :id', { id })
      .getRawOne<{ total: number }>();
    const total = counted?.total ?? 0;
    const page = { total, offset: params.offset };

    if (params.offset >= total) {
      return page;
    }

    const respondent = await this.dataSource.manager
      .createQueryBuilder(SurveyAnswer, 'answer')
      .innerJoin(SurveyQuestion, 'question', 'question.id = answer.question_id')
      .select('answer.user_id', 'userId')
      .addSelect('MIN(answer.created_at)', 'submittedAt')
      .addSelect('bool_or(answer.is_anonymous)', 'anonymous')
      .where('question.survey_id = :id', { id })
      .groupBy('answer.user_id')
      .orderBy('MIN(answer.created_at)', 'ASC')
      .addOrderBy('answer.user_id', 'ASC')
      .offset(params.offset)
      .limit(1)
      .getRawOne<{ userId: string; submittedAt: Date; anonymous: boolean }>();

    if (!respondent) {
      return page;
    }

    const answers = await this.dataSource.manager
      .createQueryBuilder(SurveyQuestion, 'question')
      .leftJoin(
        SurveyAnswer,
        'answer',
        'answer.question_id = question.id AND answer.user_id = :userId',
        { userId: respondent.userId },
      )
      .select('question.id', 'questionId')
      .addSelect('question.question', 'question')
      .addSelect('question.question_type', 'questionType')
      .addSelect('answer.answer', 'answer')
      .where('question.survey_id = :id', { id })
      .orderBy('question.position', 'ASC')
      .getRawMany<
        NonNullable<SurveyResponseAt['response']>['answers'][number]
      >();

    const author = respondent.anonymous
      ? null
      : await this.dataSource.manager.findOne(User, {
          select: { id: true, name: true, avatarPublicId: true },
          where: { id: respondent.userId },
        });

    return {
      ...page,
      response: {
        ...(author && {
          user: {
            id: author.id,
            name: author.name,
            avatarPublicId: author.avatarPublicId,
          },
        }),
        submittedAt: respondent.submittedAt,
        answers,
      },
    };
  }

  /**
   * Sửa khảo sát, kể cả đang chạy hoặc đã kết thúc. Thời gian theo trạng thái hiện tại:
   * - sắp tới: sửa cả startsAt (không ở quá khứ, lệch ≤ 5 phút vẫn nhận) và endsAt;
   * - đang chạy: startsAt gửi lên bị bỏ qua; endsAt rút sớm được nhưng không ở quá khứ;
   * - đã kết thúc: chỉ sửa chữ, startsAt và endsAt gửi lên bị bỏ qua.
   * Câu hỏi: câu cũ không có trong body thì xóa (câu trả lời xóa theo), có id thì sửa,
   * không id thì thêm; position = thứ tự trong body. Lần lưu nào cũng ghi log.
   */
  async update(
    user: AuthUser,
    id: string,
    dto: UpdateSurveyDto,
  ): Promise<PublisherSurveyDetail> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      false,
    );

    await this.dataSource.transaction(async (manager) => {
      const survey = await this.lockSurvey(manager, id, publisherId);
      const now = Date.now();
      let startsAt = survey.startsAt;
      let endsAt = survey.endsAt;

      if (now < survey.startsAt.getTime()) {
        startsAt = new Date(dto.startsAt);
        endsAt = new Date(dto.endsAt);

        if (startsAt.getTime() < now - START_GRACE_MS) {
          throw new AppException(ERRORS.SURVEY_START_IN_PAST);
        }
      } else if (now < survey.endsAt.getTime()) {
        endsAt = new Date(dto.endsAt);

        if (endsAt.getTime() < now - START_GRACE_MS) {
          throw new AppException(ERRORS.SURVEY_END_IN_PAST);
        }
      }

      if (endsAt <= startsAt) {
        throw new AppException(ERRORS.SURVEY_END_BEFORE_START);
      }

      const existing = await manager.find(SurveyQuestion, {
        select: { id: true },
        where: { surveyId: id },
      });
      const existingIds = new Set(existing.map((question) => question.id));
      const keptIds = new Set<string>();

      for (const question of dto.questions) {
        if (question.id !== undefined) {
          if (!existingIds.has(question.id)) {
            throw new AppException(ERRORS.SURVEY_QUESTION_NOT_FOUND);
          }

          keptIds.add(question.id);
        }
      }

      const removedIds = [...existingIds].filter(
        (questionId) => !keptIds.has(questionId),
      );

      if (removedIds.length > 0) {
        await manager.delete(SurveyQuestion, { id: In(removedIds) });
      }

      for (const [position, question] of dto.questions.entries()) {
        const fields = {
          position,
          question: question.question,
          questionType: question.questionType,
          options:
            question.questionType === SurveyQuestionType.MULTIPLE_CHOICE
              ? question.options
              : null,
        };

        if (question.id === undefined) {
          await manager.insert(SurveyQuestion, { surveyId: id, ...fields });
        } else {
          await manager.update(SurveyQuestion, { id: question.id }, fields);
        }
      }

      await manager.update(
        Survey,
        { id },
        {
          title: dto.title,
          description: dto.description || null,
          startsAt,
          endsAt,
        },
      );
      await writeSystemLog(manager, user.id, {
        actionType: SystemActionType.SURVEY_UPDATE,
        targetId: id,
        targetName: dto.title,
        note: dto.note,
      });
    });

    return this.detail(publisherId, id);
  }

  /** Chi tiết khảo sát của NXB này kèm câu hỏi theo thứ tự; không có → 404 */
  private async detail(
    publisherId: string,
    id: string,
  ): Promise<PublisherSurveyDetail> {
    const survey = await this.dataSource.manager
      .createQueryBuilder(Survey, 'survey')
      .select('survey.id', 'id')
      .addSelect('survey.title', 'title')
      .addSelect('survey.description', 'description')
      .addSelect('survey.starts_at', 'startsAt')
      .addSelect('survey.ends_at', 'endsAt')
      .addSelect('survey.survey_status', 'status')
      .addSelect(STATE_SQL, 'state')
      .addSelect(
        '(SELECT COUNT(DISTINCT sa.user_id)::int FROM survey_answers sa JOIN survey_questions sq ON sq.id = sa.question_id WHERE sq.survey_id = survey.id)',
        'answerCount',
      )
      .addSelect('survey.created_at', 'createdAt')
      .addSelect('survey.updated_at', 'updatedAt')
      .where('survey.id = :id', { id })
      .andWhere('survey.publisher_id = :publisherId', { publisherId })
      .getRawOne<Omit<PublisherSurveyDetail, 'questions'>>();

    if (!survey) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    const questions = await this.dataSource.manager
      .createQueryBuilder(SurveyQuestion, 'question')
      .select('question.id', 'id')
      .addSelect('question.question', 'question')
      .addSelect('question.question_type', 'questionType')
      .addSelect('question.options', 'options')
      .where('question.survey_id = :id', { id })
      .orderBy('question.position', 'ASC')
      .getRawMany<PublisherSurveyQuestion>();

    return { ...survey, questions };
  }

  /**
   * Xóa hẳn khảo sát (kể cả đang chạy); câu hỏi và câu trả lời xóa theo (CASCADE).
   * Khóa dòng để không chạy chen với sửa / ẩn cùng lúc.
   */
  async remove(
    user: AuthUser,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      false,
    );

    await this.dataSource.transaction(async (manager) => {
      const survey = await this.lockSurvey(manager, id, publisherId);

      await manager.delete(Survey, { id });
      await writeSystemLog(manager, user.id, {
        actionType: SystemActionType.SURVEY_DELETION,
        targetId: id,
        targetName: survey.title,
        note,
      });
    });

    return {};
  }

  /**
   * Ẩn khảo sát với độc giả, ở mọi thời điểm (sắp tới, đang chạy, đã kết thúc).
   * Khảo sát ẩn vẫn sửa, xóa và xem kết quả được.
   */
  async hide(
    user: AuthUser,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      false,
    );

    await this.dataSource.transaction(async (manager) => {
      const survey = await this.lockSurvey(manager, id, publisherId);

      if (survey.status === SurveyStatus.HIDDEN) {
        throw new AppException(ERRORS.SURVEY_ALREADY_HIDDEN);
      }

      await manager.update(Survey, { id }, { status: SurveyStatus.HIDDEN });
      await writeSystemLog(manager, user.id, {
        actionType: SystemActionType.SURVEY_HIDDEN,
        targetId: id,
        targetName: survey.title,
        note,
      });
    });

    return {};
  }

  /** Hiện lại khảo sát (NXB đang bị đình chỉ thì độc giả vẫn chưa thấy). */
  async unhide(
    user: AuthUser,
    id: string,
    note: string,
  ): Promise<Record<string, never>> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      false,
    );

    await this.dataSource.transaction(async (manager) => {
      const survey = await this.lockSurvey(manager, id, publisherId);

      if (survey.status !== SurveyStatus.HIDDEN) {
        throw new AppException(ERRORS.SURVEY_NOT_HIDDEN);
      }

      await manager.update(Survey, { id }, { status: SurveyStatus.ACTIVE });
      await writeSystemLog(manager, user.id, {
        actionType: SystemActionType.SURVEY_UNHIDDEN,
        targetId: id,
        targetName: survey.title,
        note,
      });
    });

    return {};
  }

  /**
   * Biên tập viên tạo khảo sát cho NXB của mình. startsAt không được ở quá khứ
   * (trễ ≤ 5 phút vẫn nhận), endsAt sau startsAt. Mỗi câu hỏi 1 dòng survey_questions.
   * NXB bị đình chỉ vẫn tạo được, chỉ là độc giả không thấy.
   */
  async create(user: AuthUser, dto: SurveyDto): Promise<SurveyCreated> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);

    if (startsAt.getTime() < Date.now() - START_GRACE_MS) {
      throw new AppException(ERRORS.SURVEY_START_IN_PAST);
    }

    if (endsAt <= startsAt) {
      throw new AppException(ERRORS.SURVEY_END_BEFORE_START);
    }

    const publisherId = await findPublisherId(
      this.dataSource.manager,
      user.id,
      false,
    );

    const survey = await this.dataSource.transaction(async (manager) => {
      const created = await manager.save(
        manager.create(Survey, {
          publisherId,
          title: dto.title,
          description: dto.description || null,
          startsAt,
          endsAt,
        }),
      );

      await manager.insert(
        SurveyQuestion,
        dto.questions.map((question, position) => ({
          surveyId: created.id,
          position,
          question: question.question,
          questionType: question.questionType,
          options:
            question.questionType === SurveyQuestionType.MULTIPLE_CHOICE
              ? question.options
              : null,
        })),
      );

      await writeSystemLog(manager, user.id, {
        actionType: SystemActionType.SURVEY_CREATION,
        targetId: created.id,
        targetName: created.title,
        note: dto.note,
      });

      return created;
    });

    return {
      id: survey.id,
      title: survey.title,
      startsAt: survey.startsAt,
      endsAt: survey.endsAt,
      createdAt: survey.createdAt,
    };
  }

  /** Khóa dòng khảo sát của NXB này để sửa / xóa; không có hoặc của NXB khác → 404 */
  private async lockSurvey(
    manager: EntityManager,
    id: string,
    publisherId: string,
  ): Promise<Survey> {
    const survey = await manager.findOne(Survey, {
      where: { id, publisherId },
      lock: { mode: 'pessimistic_write' },
    });

    if (!survey) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return survey;
  }
}
