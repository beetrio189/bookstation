import { ValidationPipe } from '@nestjs/common';
import { NewestBooksQuery } from '../../../../src/modules/books/dto/newest-books.query';
import { validationExceptionFactory } from '../../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});
const query = (value: object) =>
  pipe.transform(value, { type: 'query', metatype: NewestBooksQuery });
const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';

describe('NewestBooksQuery', () => {
  it('accepts no position (first page)', async () => {
    await expect(query({})).resolves.toEqual({});
  });

  it('accepts a real date with a uuidv7', async () => {
    await expect(
      query({ afterDate: '2026-11-18', afterId: ID }),
    ).resolves.toEqual({ afterDate: '2026-11-18', afterId: ID });
  });

  it.each([
    ['only afterDate', { afterDate: '2026-11-18' }],
    ['only afterId', { afterId: ID }],
    ['a date that does not exist', { afterDate: '2024-02-31', afterId: ID }],
    ['a date with time', { afterDate: '2026-11-18T10:00:00Z', afterId: ID }],
    ['an ISO week date', { afterDate: '2026-W47', afterId: ID }],
    ['an ordinal date', { afterDate: '2026-322', afterId: ID }],
    ['a date without dashes', { afterDate: '20261118', afterId: ID }],
    ['an id that is not a uuid', { afterDate: '2026-11-18', afterId: 'abc' }],
  ])('rejects %s', async (_label, value) => {
    await expect(query(value)).rejects.toMatchObject({ status: 400 });
  });
});
