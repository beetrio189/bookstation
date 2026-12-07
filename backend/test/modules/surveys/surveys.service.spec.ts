import { DataSource } from 'typeorm';
import { SurveysService } from '../../../src/modules/surveys/surveys.service';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('SurveysService', () => {
  const queryBuilder = {
    getRawMany: jest.fn(),
    getRawOne: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
    'andWhere',
    'orderBy',
    'addOrderBy',
    'limit',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const service = new SurveysService({
    manager: { createQueryBuilder: jest.fn(() => queryBuilder) },
  } as unknown as DataSource);

  const startsAt = new Date('2026-12-01T00:00:00Z');
  const surveyOf = (i: number) => ({
    id: `0000000${i}-0000-7000-8000-000000000000`,
    title: `Khảo sát ${i}`,
    description: null,
    startsAt,
    endsAt: new Date(`2026-12-1${i}T00:00:00.123Z`),
    endsAtCursor: `2026-12-1${i}T00:00:00.123456Z`,
    publisherId: 'p1',
    publisherName: 'Kim Đồng',
    publisherSlug: 'kim-dong',
    publisherLogoPublicId: null,
  });

  beforeEach(() => jest.clearAllMocks());

  it('returns 10 open surveys of non-suspended publishers, ending soonest first, and the 10th position in microseconds', async () => {
    queryBuilder.getRawMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => surveyOf(i)),
    );

    const page = await service.listOpen({});

    expect(page.items).toHaveLength(10);
    expect(page.items[0]).toEqual({
      id: surveyOf(0).id,
      title: 'Khảo sát 0',
      description: null,
      startsAt,
      endsAt: surveyOf(0).endsAt,
      publisher: {
        id: 'p1',
        name: 'Kim Đồng',
        slug: 'kim-dong',
        logoPublicId: null,
      },
    });
    expect(page.next).toEqual({
      afterEndsAt: surveyOf(9).endsAtCursor,
      afterId: surveyOf(9).id,
    });
    expect(queryBuilder.where).toHaveBeenCalledWith(
      's.survey_status = :surveyStatus',
      { surveyStatus: 'active' },
    );
    // Trang đầu không có điều kiện vị trí
    expect(queryBuilder.andWhere.mock.calls).toEqual([
      ['s.starts_at <= now()'],
      ['s.ends_at > now()'],
      ['p.status = :publisherStatus', { publisherStatus: 'active' }],
    ]);
    expect(queryBuilder.orderBy).toHaveBeenCalledWith('s.ends_at', 'ASC');
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('s.id', 'ASC');
    expect(queryBuilder.limit).toHaveBeenCalledWith(11);
  });

  it('reads after the given position and omits next on the last page', async () => {
    queryBuilder.getRawMany.mockResolvedValue([surveyOf(1)]);

    const page = await service.listOpen({
      afterEndsAt: '2026-12-10T00:00:00.123456Z',
      afterId: '00000009-0000-7000-8000-000000000000',
    });

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      '(s.ends_at, s.id) > (CAST(:afterEndsAt AS timestamptz), CAST(:afterId AS uuid))',
      {
        afterEndsAt: '2026-12-10T00:00:00.123456Z',
        afterId: '00000009-0000-7000-8000-000000000000',
      },
    );
    expect(page).toEqual({
      items: [expect.objectContaining({ id: surveyOf(1).id })],
    });
  });

  it('filters by publisher only when publisherId is given', async () => {
    queryBuilder.getRawMany.mockResolvedValue([]);
    const publisherId = '01a22b1b-9773-7d6b-983a-b4f35615afb2';

    await service.listOpen({});
    expect(queryBuilder.andWhere).not.toHaveBeenCalledWith(
      's.publisher_id = :publisherId',
      expect.anything(),
    );

    await service.listOpen({ publisherId });
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      's.publisher_id = :publisherId',
      { publisherId },
    );
  });

  describe('findOne', () => {
    const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';
    const surveyRow = (state: 'running' | 'ended') => ({
      id: ID,
      title: 'Khảo sát',
      description: 'Mô tả',
      startsAt,
      endsAt: new Date('2026-12-20T00:00:00Z'),
      state,
      publisherId: 'p1',
      publisherName: 'Kim Đồng',
      publisherSlug: 'kim-dong',
      publisherLogoPublicId: null,
    });
    const questions = [
      {
        id: 'q1',
        question: 'Bạn thích thể loại nào?',
        questionType: 'multiple_choice',
        options: ['Trinh thám', 'Lãng mạn'],
      },
      {
        id: 'q2',
        question: 'Vì sao?',
        questionType: 'paragraph',
        options: null,
      },
    ];

    it('returns a running survey with its questions in order', async () => {
      queryBuilder.getRawOne.mockResolvedValue(surveyRow('running'));
      queryBuilder.getRawMany.mockResolvedValue(questions);

      const survey = await service.findOne(ID);

      expect(survey).toEqual({
        id: ID,
        title: 'Khảo sát',
        description: 'Mô tả',
        startsAt,
        endsAt: new Date('2026-12-20T00:00:00Z'),
        state: 'running',
        publisher: {
          id: 'p1',
          name: 'Kim Đồng',
          slug: 'kim-dong',
          logoPublicId: null,
        },
        questions,
      });
      // Bị ẩn, chưa bắt đầu, NXB bị đình chỉ → không tìm thấy
      expect(queryBuilder.where).toHaveBeenCalledWith('s.id = :id', { id: ID });
      expect(queryBuilder.andWhere.mock.calls).toEqual([
        ['s.survey_status = :surveyStatus', { surveyStatus: 'active' }],
        ['s.starts_at <= now()'],
        ['p.status = :publisherStatus', { publisherStatus: 'active' }],
      ]);
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('q.position', 'ASC');
    });

    it('returns an ended survey without questions', async () => {
      queryBuilder.getRawOne.mockResolvedValue(surveyRow('ended'));

      const survey = await service.findOne(ID);

      expect(survey.state).toBe('ended');
      expect(survey).not.toHaveProperty('questions');
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
    });

    it('throws NOT_FOUND when the survey cannot be shown', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.findOne(ID)).rejects.toMatchObject({
        response: { code: ERRORS.NOT_FOUND.code },
      });
    });
  });

  describe('findMine', () => {
    const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';
    const USER = '01a2125e-a264-7a98-a289-ca1c829a4f99';

    it('returns the ballot of the current questions, anonymous if any row is, sent at the earliest row', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ isRunning: true });
      queryBuilder.getRawMany.mockResolvedValue([
        {
          questionId: 'q1',
          answer: 'Lựa chọn đã bị sửa',
          isAnonymous: false,
          createdAt: new Date('2026-12-02T10:00:00Z'),
        },
        {
          questionId: 'q2',
          answer: 'Câu tự luận',
          isAnonymous: true,
          createdAt: new Date('2026-12-01T10:00:00Z'),
        },
      ]);

      const ballot = await service.findMine(USER, ID);

      expect(ballot).toEqual({
        isAnonymous: true,
        submittedAt: new Date('2026-12-01T10:00:00Z'),
        answers: [
          { questionId: 'q1', answer: 'Lựa chọn đã bị sửa' },
          { questionId: 'q2', answer: 'Câu tự luận' },
        ],
      });
      // Khảo sát không xem được thì 404 như GET /surveys/:id
      expect(queryBuilder.andWhere.mock.calls.slice(0, 3)).toEqual([
        ['s.survey_status = :surveyStatus', { surveyStatus: 'active' }],
        ['s.starts_at <= now()'],
        ['p.status = :publisherStatus', { publisherStatus: 'active' }],
      ]);
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'a.user_id = :userId',
        { userId: USER },
      );
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('q.position', 'ASC');
    });

    it('returns {} when the reader has not answered', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ isRunning: true });
      queryBuilder.getRawMany.mockResolvedValue([]);

      await expect(service.findMine(USER, ID)).resolves.toEqual({});
    });

    it('returns {} without reading answers when the survey has ended', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ isRunning: false });

      await expect(service.findMine(USER, ID)).resolves.toEqual({});
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
    });

    it('throws NOT_FOUND when the survey cannot be shown', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.findMine(USER, ID)).rejects.toMatchObject({
        response: { code: ERRORS.NOT_FOUND.code },
      });
    });
  });
});
