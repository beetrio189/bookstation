import { ValidationPipe } from '@nestjs/common';
import { MySurveysQuery } from '../../../../src/modules/surveys/dto/my-surveys.query';
import { validationExceptionFactory } from '../../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});
const query = (value: object) =>
  pipe.transform(value, { type: 'query', metatype: MySurveysQuery });
const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';

describe('MySurveysQuery', () => {
  it('accepts no position (first page)', async () => {
    await expect(query({})).resolves.toEqual({});
  });

  it('accepts a microsecond UTC time with a uuidv7', async () => {
    await expect(
      query({ afterSubmittedAt: '2026-12-05T04:36:00.123456Z', afterId: ID }),
    ).resolves.toEqual({
      afterSubmittedAt: '2026-12-05T04:36:00.123456Z',
      afterId: ID,
    });
  });

  it.each([
    ['only afterSubmittedAt', { afterSubmittedAt: '2026-12-05T04:36:00Z' }],
    ['only afterId', { afterId: ID }],
    ['a date only', { afterSubmittedAt: '2026-12-05', afterId: ID }],
    [
      'a time with an offset',
      { afterSubmittedAt: '2026-12-05T04:36:00+07:00', afterId: ID },
    ],
    [
      'an id that is not a uuid',
      { afterSubmittedAt: '2026-12-05T04:36:00Z', afterId: 'abc' },
    ],
  ])('rejects %s', async (_label, value) => {
    await expect(query(value)).rejects.toMatchObject({ status: 400 });
  });
});
