import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
  SurveyDto,
  UpdateSurveyDto,
} from '../../../src/modules/publishers/dto/survey.dto';

const body = (questions: unknown[]) => ({
  title: '  Khảo sát  ',
  startsAt: '2027-01-01T00:00:00+07:00',
  endsAt: '2027-02-01T00:00:00+07:00',
  questions,
});

const errorsOf = async (plain: object) => {
  const dto = plainToInstance(SurveyDto, plain);
  const errors = await validate(dto, { whitelist: true });
  const messages: string[] = [];
  const walk = (list: typeof errors) =>
    list.forEach((error) => {
      messages.push(...Object.values(error.constraints ?? {}));
      walk(error.children ?? []);
    });
  walk(errors);
  return { dto, messages };
};

describe('SurveyDto', () => {
  it('accepts a valid survey, trims text and drops question ids', async () => {
    const { dto, messages } = await errorsOf(
      body([
        {
          id: 'tu-dat',
          question: ' Thể loại? ',
          questionType: 'multiple_choice',
          options: [' Có ', 'Không'],
        },
        { question: 'Góp ý?', questionType: 'paragraph' },
      ]),
    );

    expect(messages).toEqual([]);
    expect(dto.title).toBe('Khảo sát');
    expect(dto.questions[0]).not.toHaveProperty('id');
    expect(dto.questions[0].options).toEqual(['Có', 'Không']);
  });

  it('rejects options that differ only by case', async () => {
    const { messages } = await errorsOf(
      body([
        {
          question: 'Đồng ý?',
          questionType: 'multiple_choice',
          options: ['Có', 'có'],
        },
      ]),
    );

    expect(messages).toContain(
      'Các lựa chọn trong một câu không được trùng nhau',
    );
  });

  it.each([
    [[], 'Khảo sát cần ít nhất 1 câu hỏi'],
    [
      Array.from({ length: 21 }, () => ({
        question: 'Góp ý?',
        questionType: 'paragraph',
      })),
      'Khảo sát có tối đa 20 câu hỏi',
    ],
    [
      [{ question: 'A?', questionType: 'multiple_choice', options: ['x'] }],
      'Mỗi câu cần ít nhất 2 lựa chọn',
    ],
    [
      [
        {
          question: 'A?',
          questionType: 'multiple_choice',
          options: Array.from({ length: 11 }, (_, i) => `x${i}`),
        },
      ],
      'Mỗi câu có tối đa 10 lựa chọn',
    ],
    [
      [{ question: 'A?', questionType: 'multiple_choice' }],
      'Lựa chọn không hợp lệ',
    ],
    [
      [{ question: 'A'.repeat(501), questionType: 'paragraph' }],
      'Câu hỏi quá dài',
    ],
    [
      [
        {
          question: 'A?',
          questionType: 'multiple_choice',
          options: ['x'.repeat(201), 'y'],
        },
      ],
      'Lựa chọn quá dài',
    ],
    [
      [{ question: 'A?', questionType: 'checkbox' }],
      'Loại câu hỏi không hợp lệ',
    ],
  ])('rejects bad questions (%#)', async (questions, message) => {
    const { messages } = await errorsOf(body(questions));

    expect(messages).toContain(message);
  });
});

describe('UpdateSurveyDto', () => {
  const errorsOfUpdate = async (questions: unknown[]) => {
    const dto = plainToInstance(UpdateSurveyDto, body(questions));
    const errors = await validate(dto, { whitelist: true });
    return {
      dto,
      messages: errors.flatMap((e) => Object.values(e.constraints ?? {})),
    };
  };
  const ID = '01A24000-0000-7000-8000-000000000001';

  it('keeps question ids (lowercased) and allows several new questions', async () => {
    const { dto, messages } = await errorsOfUpdate([
      { id: ID, question: 'A?', questionType: 'paragraph' },
      { question: 'B?', questionType: 'paragraph' },
      { question: 'C?', questionType: 'paragraph' },
    ]);

    expect(messages).toEqual([]);
    expect(dto.questions[0].id).toBe(ID.toLowerCase());
  });

  it('rejects the same question id twice', async () => {
    const { messages } = await errorsOfUpdate([
      { id: ID, question: 'A?', questionType: 'paragraph' },
      { id: ID.toLowerCase(), question: 'B?', questionType: 'paragraph' },
    ]);

    expect(messages).toContain('Câu hỏi bị trùng');
  });
});
