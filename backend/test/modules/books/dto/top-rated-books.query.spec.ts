import { ValidationPipe } from '@nestjs/common';
import { TopRatedBooksQuery } from '../../../../src/modules/books/dto/top-rated-books.query';
import { validationExceptionFactory } from '../../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});
const query = (value: object) =>
  pipe.transform(value, { type: 'query', metatype: TopRatedBooksQuery });
const ID = '01a2125e-a264-7a98-a289-ca1c829a4f88';

describe('TopRatedBooksQuery', () => {
  it('accepts no position (first page)', async () => {
    await expect(query({})).resolves.toEqual({});
  });

  it.each(['0.00', '4.36', '5.00'])(
    'accepts score %s with a count and an id (count comes as a string in the URL)',
    async (afterScore) => {
      await expect(
        query({ afterScore, afterCount: '41', afterId: ID }),
      ).resolves.toEqual({ afterScore, afterCount: 41, afterId: ID });
    },
  );

  it.each([
    ['only afterScore', { afterScore: '4.36' }],
    ['score and count without id', { afterScore: '4.36', afterCount: '41' }],
    ['only afterId', { afterId: ID }],
    ['a score above 5', { afterScore: '5.01', afterCount: '1', afterId: ID }],
    [
      'a score with 1 decimal',
      { afterScore: '4.3', afterCount: '1', afterId: ID },
    ],
    ['a negative score', { afterScore: '-1.00', afterCount: '1', afterId: ID }],
    ['a negative count', { afterScore: '4.36', afterCount: '-1', afterId: ID }],
    ['a decimal count', { afterScore: '4.36', afterCount: '1.5', afterId: ID }],
    [
      'an id that is not a uuid',
      { afterScore: '4.36', afterCount: '1', afterId: 'abc' },
    ],
  ])('rejects %s', async (_label, value) => {
    await expect(query(value)).rejects.toMatchObject({ status: 400 });
  });
});
