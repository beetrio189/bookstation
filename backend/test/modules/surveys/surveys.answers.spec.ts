import { DataSource, QueryFailedError } from 'typeorm';
import { SurveyQuestionType } from '../../../src/modules/surveys/entities/survey-question.entity';
import { SurveysService } from '../../../src/modules/surveys/surveys.service';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('SurveysService.create / update', () => {
  const queryBuilder = {
    getRawOne: jest.fn(),
    getExists: jest.fn(),
    getRawMany: jest.fn(),
    execute: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'orderBy',
    'where',
    'andWhere',
    'setLock',
    'insert',
    'into',
    'values',
    'orUpdate',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const manager = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    find: jest.fn(),
    insert: jest.fn(),
  };
  const service = new SurveysService({
    transaction: jest.fn((run: (m: typeof manager) => Promise<unknown>) =>
      run(manager),
    ),
  } as unknown as DataSource);

  const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';
  const USER = '01a2125e-a264-7a98-a289-ca1c829a4f99';
  const questions = [
    {
      id: 'q1',
      questionType: SurveyQuestionType.MULTIPLE_CHOICE,
      options: ['Trinh thám', 'Lãng mạn'],
    },
    { id: 'q2', questionType: SurveyQuestionType.PARAGRAPH, options: null },
  ];
  const valid = {
    isAnonymous: true,
    answers: [
      { questionId: 'q2', answer: 'Vì hay' },
      { questionId: 'q1', answer: 'Lãng mạn' },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();
    queryBuilder.getRawOne.mockResolvedValue({ isRunning: true });
    queryBuilder.getExists.mockResolvedValue(false);
    manager.find.mockResolvedValue(questions);
  });

  it('locks the survey for share and inserts one row per answer with the anonymous flag', async () => {
    await expect(service.create(USER, ID, valid)).resolves.toEqual({});

    expect(queryBuilder.setLock).toHaveBeenCalledWith(
      'pessimistic_read',
      undefined,
      ['s'],
    );
    expect(queryBuilder.andWhere.mock.calls.slice(0, 3)).toEqual([
      ['s.survey_status = :surveyStatus', { surveyStatus: 'active' }],
      ['s.starts_at <= now()'],
      ['p.status = :publisherStatus', { publisherStatus: 'active' }],
    ]);
    expect(manager.insert).toHaveBeenCalledWith(expect.anything(), [
      { questionId: 'q2', userId: USER, isAnonymous: true, answer: 'Vì hay' },
      {
        questionId: 'q1',
        userId: USER,
        isAnonymous: true,
        answer: 'Lãng mạn',
      },
    ]);
  });

  it('throws NOT_FOUND when the survey cannot be shown', async () => {
    queryBuilder.getRawOne.mockResolvedValue(undefined);

    await expect(service.create(USER, ID, valid)).rejects.toMatchObject({
      response: { code: ERRORS.NOT_FOUND.code },
    });
  });

  it('throws SURVEY_ENDED when the survey has ended', async () => {
    queryBuilder.getRawOne.mockResolvedValue({ isRunning: false });

    await expect(service.create(USER, ID, valid)).rejects.toMatchObject({
      response: { code: ERRORS.SURVEY_ENDED.code },
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('throws SURVEY_ALREADY_ANSWERED when the reader already has a ballot', async () => {
    queryBuilder.getExists.mockResolvedValue(true);

    await expect(service.create(USER, ID, valid)).rejects.toMatchObject({
      response: { code: ERRORS.SURVEY_ALREADY_ANSWERED.code },
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('maps a concurrent duplicate insert to SURVEY_ALREADY_ANSWERED', async () => {
    manager.insert.mockRejectedValueOnce(
      new QueryFailedError('INSERT', [], {
        code: '23505',
      } as unknown as Error),
    );

    await expect(service.create(USER, ID, valid)).rejects.toMatchObject({
      response: { code: ERRORS.SURVEY_ALREADY_ANSWERED.code },
    });
  });

  it.each([
    ['a missing question', [{ questionId: 'q1', answer: 'Lãng mạn' }]],
    [
      'a question of another survey',
      [
        { questionId: 'q1', answer: 'Lãng mạn' },
        { questionId: 'q9', answer: 'Vì hay' },
      ],
    ],
    [
      'an option that no longer exists',
      [
        { questionId: 'q1', answer: 'Lãng mạng' },
        { questionId: 'q2', answer: 'Vì hay' },
      ],
    ],
    [
      'an option in another case',
      [
        { questionId: 'q1', answer: 'lãng mạn' },
        { questionId: 'q2', answer: 'Vì hay' },
      ],
    ],
    [
      'an extra answer',
      [
        { questionId: 'q1', answer: 'Lãng mạn' },
        { questionId: 'q2', answer: 'Vì hay' },
        { questionId: 'q3', answer: 'Thêm' },
      ],
    ],
  ])('throws SURVEY_ANSWERS_OUTDATED for %s', async (_label, answers) => {
    await expect(
      service.create(USER, ID, { isAnonymous: false, answers }),
    ).rejects.toMatchObject({
      response: { code: ERRORS.SURVEY_ANSWERS_OUTDATED.code },
    });
    expect(manager.insert).not.toHaveBeenCalled();
  });

  describe('update', () => {
    const ballotRows = [
      {
        questionId: 'q1',
        answer: 'Lãng mạn',
        isAnonymous: true,
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
      {
        questionId: 'q2',
        answer: 'Vì hay',
        isAnonymous: true,
        createdAt: new Date('2026-12-03T10:00:00Z'),
      },
    ];

    beforeEach(() => {
      queryBuilder.getExists.mockResolvedValue(true);
      queryBuilder.getRawMany.mockResolvedValue(ballotRows);
    });

    it('upserts keeping id and created_at, writing only changed rows, and returns the ballot', async () => {
      await expect(service.update(USER, ID, valid)).resolves.toEqual({
        isAnonymous: true,
        submittedAt: new Date('2026-12-01T10:00:00Z'),
        answers: [
          { questionId: 'q1', answer: 'Lãng mạn' },
          { questionId: 'q2', answer: 'Vì hay' },
        ],
      });

      expect(queryBuilder.setLock).toHaveBeenCalledWith(
        'pessimistic_read',
        undefined,
        ['s'],
      );
      expect(queryBuilder.values).toHaveBeenCalledWith([
        { questionId: 'q2', userId: USER, isAnonymous: true, answer: 'Vì hay' },
        {
          questionId: 'q1',
          userId: USER,
          isAnonymous: true,
          answer: 'Lãng mạn',
        },
      ]);
      expect(queryBuilder.orUpdate).toHaveBeenCalledWith(
        ['answer', 'is_anonymous'],
        ['question_id', 'user_id'],
        { skipUpdateIfNoValuesChanged: true },
      );
      expect(queryBuilder.execute).toHaveBeenCalledTimes(1);
      expect(queryBuilder.orderBy).toHaveBeenCalledWith('q.position', 'ASC');
    });

    it('throws NOT_FOUND when the reader has no ballot yet', async () => {
      queryBuilder.getExists.mockResolvedValue(false);

      await expect(service.update(USER, ID, valid)).rejects.toMatchObject({
        response: { code: ERRORS.NOT_FOUND.code },
      });
      expect(queryBuilder.execute).not.toHaveBeenCalled();
    });

    it('throws SURVEY_ENDED when the survey has ended', async () => {
      queryBuilder.getRawOne.mockResolvedValue({ isRunning: false });

      await expect(service.update(USER, ID, valid)).rejects.toMatchObject({
        response: { code: ERRORS.SURVEY_ENDED.code },
      });
      expect(queryBuilder.execute).not.toHaveBeenCalled();
    });

    it('throws SURVEY_ANSWERS_OUTDATED when an option no longer exists', async () => {
      await expect(
        service.update(USER, ID, {
          isAnonymous: false,
          answers: [
            { questionId: 'q1', answer: 'Lãng mạng' },
            { questionId: 'q2', answer: 'Vì hay' },
          ],
        }),
      ).rejects.toMatchObject({
        response: { code: ERRORS.SURVEY_ANSWERS_OUTDATED.code },
      });
      expect(queryBuilder.execute).not.toHaveBeenCalled();
    });
  });
});
