import { DataSource } from 'typeorm';
import { AdminStatsService } from '../../../src/modules/admin/admin-stats.service';
import { RoleCode } from '../../../src/utils/enums/role-code.enum';
import { UserStatus } from '../../../src/utils/enums/user-status.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('AdminStatsService', () => {
  const queryBuilder = {
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
  } as Record<string, jest.Mock>;
  for (const method of [
    'innerJoin',
    'select',
    'addSelect',
    'where',
    'groupBy',
    'addGroupBy',
    'setParameters',
  ]) {
    queryBuilder[method] = jest.fn(() => queryBuilder);
  }

  const dataSource = {
    manager: { createQueryBuilder: jest.fn(() => queryBuilder) },
    query: jest.fn(),
  };
  const service = new AdminStatsService(dataSource as unknown as DataSource);

  beforeEach(() => {
    jest.clearAllMocks();
    dataSource.query.mockResolvedValue([]);
  });

  it('counts users by role and status (without publishers) and publishers in 3 groups', async () => {
    queryBuilder.getRawMany.mockResolvedValue([
      { role: RoleCode.READER, status: UserStatus.ACTIVE, count: 98 },
      { role: RoleCode.READER, status: UserStatus.LOCKED, count: 2 },
      { role: RoleCode.EDITOR, status: UserStatus.LOCKED, count: 5 },
    ]);
    queryBuilder.getRawOne.mockResolvedValue({
      active: 55,
      locked: 2,
      suspended: 3,
    });

    await expect(service.overview()).resolves.toEqual({
      users: {
        reader: { active: 98, locked: 2 },
        editor: { active: 0, locked: 5 },
        moderator: { active: 0, locked: 0 },
        sales: { active: 0, locked: 0 },
        admin: { active: 0, locked: 0 },
      },
      publishers: { active: 55, locked: 2, suspended: 3 },
    });
    expect(queryBuilder.where).toHaveBeenCalledWith('u.role <> :publisher', {
      publisher: RoleCode.PUBLISHER,
    });
  });

  it('counts new readers per bucket', async () => {
    await expect(
      service.timeline({ from: '2026-01-01', to: '2026-12-10' }),
    ).resolves.toEqual({ unit: 'month', buckets: [] });

    const [sql, params] = dataSource.query.mock.calls[0] as [string, unknown[]];
    expect(sql).toContain("u.role = 'reader'");
    expect(params).toEqual(['2026-01-01', '2026-12-10', 'month', '1 month']);
  });

  it('rejects a range starting before 01/01/2026', async () => {
    await expect(
      service.timeline({ from: '2025-12-31', to: '2026-12-10' }),
    ).rejects.toMatchObject({ code: ERRORS.VALIDATION_ERROR.code });
    expect(dataSource.query).not.toHaveBeenCalled();
  });
});
