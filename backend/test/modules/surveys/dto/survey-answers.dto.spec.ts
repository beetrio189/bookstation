import { ValidationPipe } from '@nestjs/common';
import { SurveyAnswersDto } from '../../../../src/modules/surveys/dto/survey-answers.dto';
import { validationExceptionFactory } from '../../../../src/utils/errors/validation-exception.factory';

const pipe = new ValidationPipe({
  transform: true,
  whitelist: true,
  exceptionFactory: validationExceptionFactory,
});
const body = (value: object) =>
  pipe.transform(value, { type: 'body', metatype: SurveyAnswersDto });
const Q1 = '01a2125e-a264-7a98-a289-ca1c829a4f88';
const Q2 = '01a2125e-a264-7a98-a289-ca1c829a4f99';

describe('SurveyAnswersDto', () => {
  it('trims answers, keeps line breaks inside and lowercases ids', async () => {
    const dto = (await body({
      isAnonymous: false,
      answers: [
        { questionId: Q1.toUpperCase(), answer: '  Dòng 1\nDòng 2  ' },
        { questionId: Q2, answer: 'Có' },
      ],
    })) as SurveyAnswersDto;

    expect(dto.answers[0]).toEqual({
      questionId: Q1,
      answer: 'Dòng 1\nDòng 2',
    });
  });

  it('accepts a 2,000-character answer', async () => {
    await expect(
      body({
        isAnonymous: true,
        answers: [{ questionId: Q1, answer: 'a'.repeat(2000) }],
      }),
    ).resolves.toBeDefined();
  });

  it.each([
    ['no isAnonymous', { answers: [{ questionId: Q1, answer: 'Có' }] }],
    [
      'a string isAnonymous',
      { isAnonymous: 'true', answers: [{ questionId: Q1, answer: 'Có' }] },
    ],
    ['no answers', { isAnonymous: false, answers: [] }],
    [
      'a blank answer',
      { isAnonymous: false, answers: [{ questionId: Q1, answer: '   ' }] },
    ],
    [
      'a 2,001-character answer',
      {
        isAnonymous: false,
        answers: [{ questionId: Q1, answer: 'a'.repeat(2001) }],
      },
    ],
    [
      'a question answered twice',
      {
        isAnonymous: false,
        answers: [
          { questionId: Q1, answer: 'Có' },
          { questionId: Q1.toUpperCase(), answer: 'Không' },
        ],
      },
    ],
    [
      'an id that is not a uuid',
      { isAnonymous: false, answers: [{ questionId: 'abc', answer: 'Có' }] },
    ],
    [
      'more than 20 answers',
      {
        isAnonymous: false,
        answers: Array.from({ length: 21 }, (_, i) => ({
          questionId: `01a2125e-a264-7a98-a289-ca1c829a4f${String(i).padStart(2, '0')}`,
          answer: 'Có',
        })),
      },
    ],
  ])('rejects %s', async (_label, value) => {
    await expect(body(value)).rejects.toMatchObject({ status: 400 });
  });
});
