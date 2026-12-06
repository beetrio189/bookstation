import { ValidationPipe } from '@nestjs/common';
import { OpenSurveysQuery } from '../../../../src/modules/surveys/dto/open-surveys.query';
import { validationExceptionFactory } from '../../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});
const query = (value: object) =>
  pipe.transform(value, { type: 'query', metatype: OpenSurveysQuery });
const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';

describe('OpenSurveysQuery', () => {
  it('accepts no position (first page)', async () => {
    await expect(query({})).resolves.toEqual({});
  });

  it.each([
    '2026-12-12T04:36:00.123456Z',
    '2026-12-12T04:36:00.123Z',
    '2026-12-12T04:36:00Z',
  ])('accepts %s with a uuidv7', async (afterEndsAt) => {
    await expect(query({ afterEndsAt, afterId: ID })).resolves.toEqual({
      afterEndsAt,
      afterId: ID,
    });
  });

  it.each([
    ['only afterEndsAt', { afterEndsAt: '2026-12-12T04:36:00Z' }],
    ['only afterId', { afterId: ID }],
    ['a date only', { afterEndsAt: '2026-12-12', afterId: ID }],
    [
      'a time that does not exist',
      { afterEndsAt: '2026-02-31T04:36:00Z', afterId: ID },
    ],
    [
      'a time with an offset',
      { afterEndsAt: '2026-12-12T04:36:00+07:00', afterId: ID },
    ],
    [
      'the Postgres text form',
      { afterEndsAt: '2026-12-12 04:36:00.123456+00', afterId: ID },
    ],
    [
      'more than microseconds',
      { afterEndsAt: '2026-12-12T04:36:00.1234567Z', afterId: ID },
    ],
    [
      'an id that is not a uuid',
      { afterEndsAt: '2026-12-12T04:36:00Z', afterId: 'abc' },
    ],
  ])('rejects %s', async (_label, value) => {
    await expect(query(value)).rejects.toMatchObject({ status: 400 });
  });
});
