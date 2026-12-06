import { DataSource } from 'typeorm';
import { MySurveysService } from '../../../src/modules/surveys/my-surveys.service';

describe('MySurveysService', () => {
  const queryBuilder = { getRawMany: jest.fn() } as Record<string, jest.Mock>;
  for (const method of [
    'select',
    'addSelect',
    'innerJoin',
    'where',
    'andWhere',
    'groupBy',
    'addGroupBy',
    'orderBy',
    'addOrderBy',
    'limit',
    'having',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }
  const service = new MySurveysService({
    manager: { createQueryBuilder: jest.fn(() => queryBuilder) },
  } as unknown as DataSource);

  const USER = '01a2125e-a264-7a98-a289-ca1c829a4f99';
  const rowOf = (i: number) => ({
    id: `0000000${i}-0000-7000-8000-000000000000`,
    title: `Khảo sát ${i}`,
    state: i % 2 ? 'ended' : 'running',
    endsAt: new Date('2026-12-20T00:00:00Z'),
    submittedAt: new Date(`2026-12-0${9 - (i % 9)}T00:00:00.123Z`),
    submittedAtCursor: `2026-12-0${9 - (i % 9)}T00:00:00.123456Z`,
    isAnonymous: i === 0,
    publisherId: 'p1',
    publisherName: 'Kim Đồng',
    publisherSlug: 'kim-dong',
    publisherLogoPublicId: null,
  });

  beforeEach(() => jest.clearAllMocks());

  it('returns 10 answered surveys of the reader, newest ballot first, and the 10th position', async () => {
    queryBuilder.getRawMany.mockResolvedValue(
      Array.from({ length: 11 }, (_, i) => rowOf(i)),
    );

    const page = await service.list(USER, {});

    expect(page.items).toHaveLength(10);
    expect(page.items[0]).toEqual({
      id: rowOf(0).id,
      title: 'Khảo sát 0',
      state: 'running',
      endsAt: rowOf(0).endsAt,
      submittedAt: rowOf(0).submittedAt,
      isAnonymous: true,
      publisher: {
        id: 'p1',
        name: 'Kim Đồng',
        slug: 'kim-dong',
        logoPublicId: null,
      },
    });
    expect(page.next).toEqual({
      afterSubmittedAt: rowOf(9).submittedAtCursor,
      afterId: rowOf(9).id,
    });
    expect(queryBuilder.where).toHaveBeenCalledWith('a.user_id = :userId', {
      userId: USER,
    });
    // Bỏ khảo sát bị ẩn và của NXB bị đình chỉ
    expect(queryBuilder.andWhere.mock.calls).toEqual([
      ['s.survey_status = :surveyStatus', { surveyStatus: 'active' }],
      ['p.status = :publisherStatus', { publisherStatus: 'active' }],
    ]);
    expect(queryBuilder.orderBy).toHaveBeenCalledWith(
      'MIN(a.created_at)',
      'DESC',
    );
    expect(queryBuilder.addOrderBy).toHaveBeenCalledWith('s.id', 'DESC');
    expect(queryBuilder.limit).toHaveBeenCalledWith(11);
    expect(queryBuilder.having).not.toHaveBeenCalled();
  });

  it('reads after the given position and omits next on the last page', async () => {
    queryBuilder.getRawMany.mockResolvedValue([rowOf(1)]);

    const page = await service.list(USER, {
      afterSubmittedAt: '2026-12-05T00:00:00.123456Z',
      afterId: '00000009-0000-7000-8000-000000000000',
    });

    expect(queryBuilder.having).toHaveBeenCalledWith(
      '(MIN(a.created_at), s.id) < (CAST(:afterSubmittedAt AS timestamptz), CAST(:afterId AS uuid))',
      {
        afterSubmittedAt: '2026-12-05T00:00:00.123456Z',
        afterId: '00000009-0000-7000-8000-000000000000',
      },
    );
    expect(page).toEqual({
      items: [expect.objectContaining({ id: rowOf(1).id })],
    });
  });
});
