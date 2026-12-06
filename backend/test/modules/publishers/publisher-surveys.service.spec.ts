import { DataSource } from 'typeorm';
import { writeSystemLog } from '../../../src/modules/admin/write-system-log';
import { findPublisherId } from '../../../src/modules/publishers/find-publisher-id';
import {
  SurveyDto,
  UpdateSurveyDto,
} from '../../../src/modules/publishers/dto/survey.dto';
import { PublisherSurveysService } from '../../../src/modules/publishers/publisher-surveys.service';
import {
  SurveyQuestion,
  SurveyQuestionType,
} from '../../../src/modules/surveys/entities/survey-question.entity';
import { Survey } from '../../../src/modules/surveys/entities/survey.entity';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { ERRORS } from '../../../src/utils/errors/errors';
import type { AuthUser } from '../../../src/utils/types/auth-user';

jest.mock('../../../src/modules/publishers/find-publisher-id');
jest.mock('../../../src/modules/admin/write-system-log');

describe('PublisherSurveysService create', () => {
  const manager = { create: jest.fn(), save: jest.fn(), insert: jest.fn() };
  const dataSource = {
    manager,
    transaction: jest.fn(),
  };
  const service = new PublisherSurveysService(
    dataSource as unknown as DataSource,
  );
  const user = { id: 'editor-user' } as AuthUser;

  const dto = (overrides: Partial<SurveyDto> = {}): SurveyDto => ({
    title: 'Bạn muốn đọc gì?',
    description: '',
    startsAt: new Date(Date.now() + 60_000).toISOString(),
    endsAt: new Date(Date.now() + 86_400_000).toISOString(),
    questions: [
      {
        question: 'Thể loại?',
        questionType: SurveyQuestionType.MULTIPLE_CHOICE,
        options: ['Trinh thám', 'Lãng mạn'],
      },
      {
        question: 'Góp ý?',
        questionType: SurveyQuestionType.PARAGRAPH,
        options: ['bị bỏ'],
      },
    ],
    note: '',
    ...overrides,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
    manager.create.mockImplementation((_: unknown, value: object) => value);
    manager.save.mockImplementation((value: object) => ({
      id: 'survey-1',
      createdAt: new Date('2026-12-04T00:00:00Z'),
      ...value,
    }));
  });

  it('saves the survey, one row per question in order, and logs', async () => {
    const input = dto();

    await expect(service.create(user, input)).resolves.toEqual({
      id: 'survey-1',
      title: input.title,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
      createdAt: new Date('2026-12-04T00:00:00Z'),
    });

    expect(manager.create).toHaveBeenCalledWith(Survey, {
      publisherId: 'publisher-1',
      title: input.title,
      description: null,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
    });
    expect(manager.insert).toHaveBeenCalledWith(SurveyQuestion, [
      {
        surveyId: 'survey-1',
        position: 0,
        question: 'Thể loại?',
        questionType: 'multiple_choice',
        options: ['Trinh thám', 'Lãng mạn'],
      },
      {
        surveyId: 'survey-1',
        position: 1,
        question: 'Góp ý?',
        questionType: 'paragraph',
        options: null,
      },
    ]);
    expect(findPublisherId).toHaveBeenCalledWith(manager, 'editor-user', false);
    expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
      actionType: SystemActionType.SURVEY_CREATION,
      targetId: 'survey-1',
      targetName: input.title,
      note: '',
    });
  });

  it('accepts a start a few minutes in the past', async () => {
    await expect(
      service.create(
        user,
        dto({ startsAt: new Date(Date.now() - 4 * 60_000).toISOString() }),
      ),
    ).resolves.toMatchObject({ id: 'survey-1' });
  });

  it('rejects a start more than 5 minutes in the past', async () => {
    await expect(
      service.create(
        user,
        dto({ startsAt: new Date(Date.now() - 6 * 60_000).toISOString() }),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SURVEY_START_IN_PAST.code });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects an end not after the start', async () => {
    const input = dto();

    await expect(
      service.create(user, { ...input, endsAt: input.startsAt }),
    ).rejects.toMatchObject({ code: ERRORS.SURVEY_END_BEFORE_START.code });
    expect(manager.save).not.toHaveBeenCalled();
  });
});

describe('PublisherSurveysService remove', () => {
  const manager = { findOne: jest.fn(), delete: jest.fn() };
  const dataSource = { manager, transaction: jest.fn() };
  const service = new PublisherSurveysService(
    dataSource as unknown as DataSource,
  );
  const user = { id: 'editor-user' } as AuthUser;

  beforeEach(() => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it('locks the own survey, deletes it and logs', async () => {
    manager.findOne.mockResolvedValue({ title: 'Khảo sát 1' });

    await expect(service.remove(user, 'survey-1', 'lý do')).resolves.toEqual(
      {},
    );
    expect(findPublisherId).toHaveBeenCalledWith(manager, 'editor-user', false);
    expect(manager.findOne).toHaveBeenCalledWith(Survey, {
      where: { id: 'survey-1', publisherId: 'publisher-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.delete).toHaveBeenCalledWith(Survey, { id: 'survey-1' });
    expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
      actionType: SystemActionType.SURVEY_DELETION,
      targetId: 'survey-1',
      targetName: 'Khảo sát 1',
      note: 'lý do',
    });
  });

  it("throws 404 for another publisher's or a missing survey", async () => {
    manager.findOne.mockResolvedValue(null);

    await expect(service.remove(user, 'survey-1', '')).rejects.toMatchObject({
      code: ERRORS.NOT_FOUND.code,
    });
    expect(manager.delete).not.toHaveBeenCalled();
    expect(writeSystemLog).not.toHaveBeenCalled();
  });
});

describe('PublisherSurveysService hide / unhide', () => {
  const manager = { findOne: jest.fn(), update: jest.fn() };
  const dataSource = { manager, transaction: jest.fn() };
  const service = new PublisherSurveysService(
    dataSource as unknown as DataSource,
  );
  const user = { id: 'editor-user' } as AuthUser;

  beforeEach(() => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it.each([
    ['hide', 'active', 'hidden', SystemActionType.SURVEY_HIDDEN],
    ['unhide', 'hidden', 'active', SystemActionType.SURVEY_UNHIDDEN],
  ] as const)(
    '%s locks the own survey, changes the status and logs',
    async (method, before, after, actionType) => {
      manager.findOne.mockResolvedValue({ title: 'KS 1', status: before });

      await expect(service[method](user, 'survey-1', '')).resolves.toEqual({});
      expect(manager.findOne).toHaveBeenCalledWith(Survey, {
        where: { id: 'survey-1', publisherId: 'publisher-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.update).toHaveBeenCalledWith(
        Survey,
        { id: 'survey-1' },
        { status: after },
      );
      expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
        actionType,
        targetId: 'survey-1',
        targetName: 'KS 1',
        note: '',
      });
    },
  );

  it.each([
    ['hide', 'hidden', ERRORS.SURVEY_ALREADY_HIDDEN.code],
    ['unhide', 'active', ERRORS.SURVEY_NOT_HIDDEN.code],
  ] as const)(
    '%s throws 409 when the survey is already %s',
    async (method, status, code) => {
      manager.findOne.mockResolvedValue({ title: 'KS 1', status });

      await expect(service[method](user, 'survey-1', '')).rejects.toMatchObject(
        { code },
      );
      expect(manager.update).not.toHaveBeenCalled();
      expect(writeSystemLog).not.toHaveBeenCalled();
    },
  );

  it.each(['hide', 'unhide'] as const)(
    "%s throws 404 for another publisher's survey",
    async (method) => {
      manager.findOne.mockResolvedValue(null);

      await expect(service[method](user, 'survey-1', '')).rejects.toMatchObject(
        { code: ERRORS.NOT_FOUND.code },
      );
      expect(manager.update).not.toHaveBeenCalled();
    },
  );
});

describe('PublisherSurveysService update', () => {
  const manager = {
    findOne: jest.fn(),
    find: jest.fn(),
    delete: jest.fn(),
    update: jest.fn(),
    insert: jest.fn(),
  };
  const dataSource = { manager, transaction: jest.fn() };
  const service = new PublisherSurveysService(
    dataSource as unknown as DataSource,
  );
  const user = { id: 'editor-user' } as AuthUser;
  const HOUR = 3_600_000;
  const at = (ms: number) => new Date(Date.now() + ms);
  let detail: jest.SpyInstance;

  const body = (overrides: Partial<UpdateSurveyDto> = {}): UpdateSurveyDto => ({
    title: 'Tiêu đề mới',
    description: '',
    startsAt: at(2 * HOUR).toISOString(),
    endsAt: at(48 * HOUR).toISOString(),
    questions: [
      {
        id: 'q-keep',
        question: 'Sửa chữ?',
        questionType: SurveyQuestionType.PARAGRAPH,
        options: ['bỏ'],
      },
      {
        question: 'Câu mới?',
        questionType: SurveyQuestionType.MULTIPLE_CHOICE,
        options: ['Có', 'Không'],
      },
    ],
    note: '',
    ...overrides,
  });

  const surveyUpdate = () =>
    manager.update.mock.calls.find(([entity]) => entity === Survey)?.[2] as
      Partial<Survey> | undefined;

  beforeEach(() => {
    jest.resetAllMocks();
    dataSource.transaction.mockImplementation(
      (work: (m: typeof manager) => unknown) => work(manager),
    );
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
    manager.find.mockResolvedValue([{ id: 'q-keep' }, { id: 'q-drop' }]);
    detail = jest
      .spyOn(service as unknown as { detail: () => Promise<unknown> }, 'detail')
      .mockResolvedValue({ id: 'survey-1' });
  });

  it('upcoming: updates times, deletes, updates and inserts questions in order, logs', async () => {
    manager.findOne.mockResolvedValue({
      title: 'Cũ',
      startsAt: at(HOUR),
      endsAt: at(24 * HOUR),
    });
    const input = body();

    await expect(service.update(user, 'survey-1', input)).resolves.toEqual({
      id: 'survey-1',
    });
    expect(manager.findOne).toHaveBeenCalledWith(Survey, {
      where: { id: 'survey-1', publisherId: 'publisher-1' },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.delete).toHaveBeenCalledWith(SurveyQuestion, {
      id: expect.objectContaining({ _value: ['q-drop'] }) as unknown,
    });
    expect(manager.update).toHaveBeenCalledWith(
      SurveyQuestion,
      { id: 'q-keep' },
      {
        position: 0,
        question: 'Sửa chữ?',
        questionType: 'paragraph',
        options: null,
      },
    );
    expect(manager.insert).toHaveBeenCalledWith(SurveyQuestion, {
      surveyId: 'survey-1',
      position: 1,
      question: 'Câu mới?',
      questionType: 'multiple_choice',
      options: ['Có', 'Không'],
    });
    expect(surveyUpdate()).toEqual({
      title: 'Tiêu đề mới',
      description: null,
      startsAt: new Date(input.startsAt),
      endsAt: new Date(input.endsAt),
    });
    expect(writeSystemLog).toHaveBeenCalledWith(manager, 'editor-user', {
      actionType: SystemActionType.SURVEY_UPDATE,
      targetId: 'survey-1',
      targetName: 'Tiêu đề mới',
      note: '',
    });
    expect(detail).toHaveBeenCalledWith('publisher-1', 'survey-1');
  });

  it('running: ignores startsAt, lets endsAt move earlier', async () => {
    const startsAt = at(-HOUR);
    manager.findOne.mockResolvedValue({ startsAt, endsAt: at(24 * HOUR) });
    const input = body({ endsAt: at(2 * HOUR).toISOString() });

    await service.update(user, 'survey-1', input);
    expect(surveyUpdate()).toMatchObject({
      startsAt,
      endsAt: new Date(input.endsAt),
    });
  });

  it('running: rejects endsAt in the past', async () => {
    manager.findOne.mockResolvedValue({
      startsAt: at(-2 * HOUR),
      endsAt: at(HOUR),
    });

    await expect(
      service.update(
        user,
        'survey-1',
        body({ endsAt: at(-10 * 60_000).toISOString() }),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SURVEY_END_IN_PAST.code });
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('ended: ignores both times, still saves text', async () => {
    const startsAt = at(-48 * HOUR);
    const endsAt = at(-HOUR);
    manager.findOne.mockResolvedValue({ startsAt, endsAt });

    await service.update(
      user,
      'survey-1',
      body({ endsAt: at(99 * HOUR).toISOString() }),
    );
    expect(surveyUpdate()).toMatchObject({
      title: 'Tiêu đề mới',
      startsAt,
      endsAt,
    });
  });

  it('upcoming: rejects a start in the past', async () => {
    manager.findOne.mockResolvedValue({
      startsAt: at(HOUR),
      endsAt: at(24 * HOUR),
    });

    await expect(
      service.update(
        user,
        'survey-1',
        body({ startsAt: at(-10 * 60_000).toISOString() }),
      ),
    ).rejects.toMatchObject({ code: ERRORS.SURVEY_START_IN_PAST.code });
  });

  it('rejects a question id from another survey before changing anything', async () => {
    manager.findOne.mockResolvedValue({
      startsAt: at(HOUR),
      endsAt: at(24 * HOUR),
    });
    const input = body();
    input.questions[0].id = 'q-foreign';

    await expect(service.update(user, 'survey-1', input)).rejects.toMatchObject(
      { code: ERRORS.SURVEY_QUESTION_NOT_FOUND.code },
    );
    expect(manager.delete).not.toHaveBeenCalled();
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
    expect(writeSystemLog).not.toHaveBeenCalled();
  });

  it("throws 404 for another publisher's survey", async () => {
    manager.findOne.mockResolvedValue(null);

    await expect(
      service.update(user, 'survey-1', body()),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
  });
});

describe('PublisherSurveysService questionResults', () => {
  // Query builder giả: mọi hàm nối chuỗi trả lại chính nó, getRaw* trả kết quả định sẵn
  const builder = (result: unknown) => {
    const qb: Record<string, jest.Mock> = {};
    for (const name of [
      'innerJoin',
      'select',
      'addSelect',
      'where',
      'andWhere',
      'groupBy',
      'orderBy',
      'limit',
    ]) {
      qb[name] = jest.fn(() => qb);
    }
    qb.getRawOne = jest.fn().mockResolvedValue(result);
    qb.getRawMany = jest.fn().mockResolvedValue(result);
    return qb;
  };
  const manager = { createQueryBuilder: jest.fn(), countBy: jest.fn() };
  const service = new PublisherSurveysService({
    manager,
  } as unknown as DataSource);
  const user = { id: 'owner-user', role: 'publisher' } as AuthUser;

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
  });

  it('choice: current options in order (with zeros), old texts last alphabetically', async () => {
    manager.createQueryBuilder
      .mockReturnValueOnce(
        builder({
          questionType: 'multiple_choice',
          options: ['Trinh thám', 'Lãng mạn', 'Kinh dị'],
        }),
      )
      .mockReturnValueOnce(
        builder([
          { answer: 'Lãng mạn', count: 5 },
          { answer: 'Đam mỹ', count: 9 },
          { answer: 'Trinh thám', count: 2 },
          { answer: 'Dã sử', count: 1 },
        ]),
      );
    manager.countBy.mockResolvedValue(17);

    await expect(
      service.questionResults(user, 'survey-1', 'q-1', {}),
    ).resolves.toEqual({
      questionType: 'multiple_choice',
      answeredCount: 17,
      choices: [
        { answer: 'Trinh thám', count: 2 },
        { answer: 'Lãng mạn', count: 5 },
        { answer: 'Kinh dị', count: 0 },
        { answer: 'Dã sử', count: 1 },
        { answer: 'Đam mỹ', count: 9 },
      ],
    });
    expect(findPublisherId).toHaveBeenCalledWith(manager, 'owner-user', true);
  });

  it('paragraph: 20 per page oldest first, next cursor when more remain', async () => {
    const rows = Array.from({ length: 21 }, (_, i) => ({
      id: `a-${String(i).padStart(2, '0')}`,
      answer: `Ý kiến ${i}`,
    }));
    const page = builder(rows);
    manager.createQueryBuilder
      .mockReturnValueOnce(
        builder({ questionType: 'paragraph', options: null }),
      )
      .mockReturnValueOnce(page);
    manager.countBy.mockResolvedValue(45);

    const result = await service.questionResults(user, 'survey-1', 'q-2', {
      afterId: 'a-prev',
    });

    expect(result).toMatchObject({
      questionType: 'paragraph',
      answeredCount: 45,
      next: { afterId: 'a-19' },
    });
    expect('answers' in result && result.answers).toHaveLength(20);
    expect(page.andWhere).toHaveBeenCalledWith('answer.id > :afterId', {
      afterId: 'a-prev',
    });
    expect(page.orderBy).toHaveBeenCalledWith('answer.id', 'ASC');
    expect(page.limit).toHaveBeenCalledWith(21);
  });

  it('paragraph: no next on the last page', async () => {
    manager.createQueryBuilder
      .mockReturnValueOnce(
        builder({ questionType: 'paragraph', options: null }),
      )
      .mockReturnValueOnce(builder([{ id: 'a-1', answer: 'x' }]));
    manager.countBy.mockResolvedValue(1);

    await expect(
      service.questionResults(user, 'survey-1', 'q-2', {}),
    ).resolves.toEqual({
      questionType: 'paragraph',
      answeredCount: 1,
      answers: [{ id: 'a-1', answer: 'x' }],
    });
  });

  it('throws 404 when the question is not in this publisher survey', async () => {
    manager.createQueryBuilder.mockReturnValueOnce(builder(undefined));

    await expect(
      service.questionResults(user, 'survey-1', 'q-x', {}),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    expect(manager.countBy).not.toHaveBeenCalled();
  });
});

describe('PublisherSurveysService responseAt', () => {
  const builder = (result: unknown) => {
    const qb: Record<string, jest.Mock> = {};
    for (const name of [
      'innerJoin',
      'leftJoin',
      'select',
      'addSelect',
      'where',
      'groupBy',
      'orderBy',
      'addOrderBy',
      'offset',
      'limit',
    ]) {
      qb[name] = jest.fn(() => qb);
    }
    qb.getRawOne = jest.fn().mockResolvedValue(result);
    qb.getRawMany = jest.fn().mockResolvedValue(result);
    return qb;
  };
  const manager = {
    existsBy: jest.fn(),
    createQueryBuilder: jest.fn(),
    findOne: jest.fn(),
  };
  const service = new PublisherSurveysService({
    manager,
  } as unknown as DataSource);
  const user = { id: 'editor-user', role: 'editor' } as AuthUser;
  const submittedAt = new Date('2026-12-01T00:00:00Z');
  const answers = [
    {
      questionId: 'q-1',
      question: 'Thể loại?',
      questionType: 'multiple_choice',
      answer: 'Trinh thám',
    },
    {
      questionId: 'q-2',
      question: 'Câu mới?',
      questionType: 'paragraph',
      answer: null,
    },
  ];

  beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(findPublisherId).mockResolvedValue('publisher-1');
    manager.existsBy.mockResolvedValue(true);
  });

  it("throws 404 for another publisher's survey", async () => {
    manager.existsBy.mockResolvedValue(false);

    await expect(
      service.responseAt(user, 'survey-1', { offset: 0 }),
    ).rejects.toMatchObject({ code: ERRORS.NOT_FOUND.code });
    expect(manager.existsBy).toHaveBeenCalledWith(Survey, {
      id: 'survey-1',
      publisherId: 'publisher-1',
    });
  });

  it('returns only the total when offset is past the last response', async () => {
    manager.createQueryBuilder.mockReturnValueOnce(builder({ total: 3 }));

    await expect(
      service.responseAt(user, 'survey-1', { offset: 3 }),
    ).resolves.toEqual({ total: 3, offset: 3 });
    expect(manager.createQueryBuilder).toHaveBeenCalledTimes(1);
  });

  it('hides the user of an anonymous response', async () => {
    const respondent = builder({
      userId: 'reader-1',
      submittedAt,
      anonymous: true,
    });
    manager.createQueryBuilder
      .mockReturnValueOnce(builder({ total: 5 }))
      .mockReturnValueOnce(respondent)
      .mockReturnValueOnce(builder(answers));

    await expect(
      service.responseAt(user, 'survey-1', { offset: 2 }),
    ).resolves.toEqual({
      total: 5,
      offset: 2,
      response: { submittedAt, answers },
    });
    expect(respondent.offset).toHaveBeenCalledWith(2);
    expect(respondent.orderBy).toHaveBeenCalledWith(
      'MIN(answer.created_at)',
      'ASC',
    );
    expect(manager.findOne).not.toHaveBeenCalled();
  });

  it('shows the user of a named response', async () => {
    manager.createQueryBuilder
      .mockReturnValueOnce(builder({ total: 1 }))
      .mockReturnValueOnce(
        builder({ userId: 'reader-1', submittedAt, anonymous: false }),
      )
      .mockReturnValueOnce(builder(answers));
    manager.findOne.mockResolvedValue({
      id: 'reader-1',
      name: 'Bằng',
      avatarPublicId: null,
    });

    await expect(
      service.responseAt(user, 'survey-1', { offset: 0 }),
    ).resolves.toMatchObject({
      response: {
        user: { id: 'reader-1', name: 'Bằng', avatarPublicId: null },
      },
    });
  });
});
