import { ValidationPipe } from '@nestjs/common';
import { AdminReportsQuery } from '../../../src/modules/admin/dto/admin-reports.query';
import { CreateReportDto } from '../../../src/modules/reports/dto/create-report.dto';
import { validationExceptionFactory } from '../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});

describe('AdminReportsQuery', () => {
  const validate = (value: unknown) =>
    pipe.transform(value, { type: 'query', metatype: AdminReportsQuery });

  it('accepts no filter at all', async () => {
    await expect(validate({})).resolves.toMatchObject({ page: 1, limit: 20 });
  });

  it.each([
    [{ from: '2026-12-01' }],
    [{ to: '2026-12-01' }],
    [{ from: '2026-12-01', to: '2026-12-01' }],
    [{ type: 'publishers', status: 'pending' }],
  ])('accepts %j', async (query) => {
    await expect(validate(query)).resolves.toMatchObject(query);
  });

  it.each([
    ['books (only for editors)', { type: 'books' }],
    ['an unknown status', { status: 'open' }],
    ['a date with time', { from: '2026-12-01T00:00:00Z' }],
    ['an impossible date', { to: '2026-02-30' }],
    ['to before from', { from: '2026-12-02', to: '2026-12-01' }],
  ])('rejects %s', async (_label, query) => {
    await expect(validate(query)).rejects.toMatchObject({ status: 400 });
  });
});

describe('CreateReportDto', () => {
  const validate = (value: unknown) =>
    pipe.transform(value, { type: 'body', metatype: CreateReportDto });
  const body = {
    targetType: 'users',
    targetId: '01900000-0000-7000-8000-000000000001',
  };

  it('trims the reason', async () => {
    await expect(
      validate({ ...body, description: '  Spam  ' }),
    ).resolves.toMatchObject({ description: 'Spam' });
  });

  it.each([
    ['missing', {}],
    ['blank', { description: '   ' }],
    ['too long', { description: 'a'.repeat(1001) }],
  ])('rejects a reason that is %s', async (_label, extra) => {
    await expect(validate({ ...body, ...extra })).rejects.toMatchObject({
      status: 400,
    });
  });
});
