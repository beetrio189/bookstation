import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { SurveyStatus } from '../../utils/enums/survey-status.enum';
import { Publisher } from '../publishers/entities/publisher.entity';
import { MySurveysQuery } from './dto/my-surveys.query';
import { SurveyAnswer } from './entities/survey-answer.entity';
import { SurveyQuestion } from './entities/survey-question.entity';
import { Survey } from './entities/survey.entity';

const PAGE_SIZE = 10;

export interface MySurveysPage {
  items: {
    id: string;
    title: string;
    state: 'running' | 'ended';
    endsAt: Date;
    submittedAt: Date;
    isAnonymous: boolean;
    publisher: {
      id: string;
      name: string;
      slug: string;
      logoPublicId: string | null;
    };
  }[];
  next?: { afterSubmittedAt: string; afterId: string };
}

@Injectable()
export class MySurveysService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Khảo sát độc giả đã trả lời (chỉ chính mình xem). Gom câu trả lời theo khảo sát: giờ
   * gửi = created_at sớm nhất, ẩn danh nếu có một dòng ẩn danh. Bỏ khảo sát bị ẩn và của
   * NXB bị đình chỉ. Mới gửi trước, mỗi lần 10; cursor giờ gửi lấy dạng chữ từ DB cho đủ
   * micro giây.
   */
  async list(userId: string, params: MySurveysQuery): Promise<MySurveysPage> {
    const query = this.dataSource.manager
      .createQueryBuilder(SurveyAnswer, 'a')
      .select('s.id', 'id')
      .addSelect('s.title', 'title')
      .addSelect(
        `CASE WHEN now() < s.ends_at THEN 'running' ELSE 'ended' END`,
        'state',
      )
      .addSelect('s.ends_at', 'endsAt')
      .addSelect('MIN(a.created_at)', 'submittedAt')
      .addSelect(
        `to_char(MIN(a.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        'submittedAtCursor',
      )
      .addSelect('bool_or(a.is_anonymous)', 'isAnonymous')
      .addSelect('p.id', 'publisherId')
      .addSelect('p.publisher_name', 'publisherName')
      .addSelect('p.slug', 'publisherSlug')
      .addSelect('p.logo_public_id', 'publisherLogoPublicId')
      .innerJoin(SurveyQuestion, 'q', 'q.id = a.question_id')
      .innerJoin(Survey, 's', 's.id = q.survey_id')
      .innerJoin(Publisher, 'p', 'p.id = s.publisher_id')
      .where('a.user_id = :userId', { userId })
      .andWhere('s.survey_status = :surveyStatus', {
        surveyStatus: SurveyStatus.ACTIVE,
      })
      .andWhere('p.status = :publisherStatus', {
        publisherStatus: PublisherStatus.ACTIVE,
      })
      .groupBy('s.id')
      .addGroupBy('p.id')
      .orderBy('MIN(a.created_at)', 'DESC')
      .addOrderBy('s.id', 'DESC')
      .limit(PAGE_SIZE + 1);

    if (params.afterSubmittedAt && params.afterId) {
      query.having(
        '(MIN(a.created_at), s.id) < (CAST(:afterSubmittedAt AS timestamptz), CAST(:afterId AS uuid))',
        {
          afterSubmittedAt: params.afterSubmittedAt,
          afterId: params.afterId,
        },
      );
    }

    const surveys = await query.getRawMany<{
      id: string;
      title: string;
      state: 'running' | 'ended';
      endsAt: Date;
      submittedAt: Date;
      submittedAtCursor: string;
      isAnonymous: boolean;
      publisherId: string;
      publisherName: string;
      publisherSlug: string;
      publisherLogoPublicId: string | null;
    }>();
    const page = surveys.slice(0, PAGE_SIZE);
    const result: MySurveysPage = {
      items: page.map((survey) => ({
        id: survey.id,
        title: survey.title,
        state: survey.state,
        endsAt: survey.endsAt,
        submittedAt: survey.submittedAt,
        isAnonymous: survey.isAnonymous,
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
      result.next = {
        afterSubmittedAt: last.submittedAtCursor,
        afterId: last.id,
      };
    }

    return result;
  }
}
