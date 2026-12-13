import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { readSheet } from 'read-excel-file/node';
import { DataSource } from 'typeorm';
import { writeSystemLog } from '../../../src/modules/admin/write-system-log';
import { BannedWordsService } from '../../../src/modules/banned-words/banned-words.service';
import { cleanText } from '../../../src/modules/banned-words/clean-text';
import { CreateBannedWordsDto } from '../../../src/modules/banned-words/dto/create-banned-words.dto';
import { BannedWord } from '../../../src/modules/banned-words/entities/banned-word.entity';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { ERRORS } from '../../../src/utils/errors/errors';

jest.mock('read-excel-file/node', () => ({ readSheet: jest.fn() }));
jest.mock('../../../src/modules/admin/write-system-log');

describe('cleanText', () => {
  it.each([
    ['  ĐỒ-NGU!! ', 'đồ ngu'],
    ['đ.m', 'đ m'],
    ['đồ\n\tngu', 'đồ ngu'],
    ['đồ ngu'.normalize('NFD'), 'đồ ngu'],
    ['đồ n​gu', 'đồ ngu'],
    ['!!! 😀', ''],
  ])('%j → %j', (input, output) => {
    expect(cleanText(input)).toBe(output);
  });
});

describe('CreateBannedWordsDto', () => {
  const errorsOf = (words: unknown) =>
    validate(plainToInstance(CreateBannedWordsDto, { words }));

  it('cleans the words before checking them', async () => {
    const dto = plainToInstance(CreateBannedWordsDto, { words: ['ĐỒ NGU!'] });

    expect(dto.words).toEqual(['đồ ngu']);
    await expect(validate(dto)).resolves.toEqual([]);
  });

  it.each([
    ['no list', undefined],
    ['an empty list', []],
    ['a non-string', [1]],
    ['a word over 50 characters', ['a'.repeat(51)]],
    ['over 2000 words', Array.from({ length: 2001 }, (_, i) => `w${i}`)],
  ])('rejects %s', async (_, words) => {
    await expect(errorsOf(words)).resolves.toHaveLength(1);
  });
});

describe('BannedWordsService', () => {
  const insertBuilder = { execute: jest.fn() } as Record<string, jest.Mock>;
  for (const method of ['insert', 'into', 'values', 'orIgnore', 'returning']) {
    insertBuilder[method] = jest.fn(() => insertBuilder);
  }
  const manager = {
    find: jest.fn(),
    findOne: jest.fn(),
    delete: jest.fn(),
    createQueryBuilder: jest.fn(() => insertBuilder),
  };
  const service = new BannedWordsService({
    manager,
    transaction: jest.fn((work: (m: typeof manager) => unknown) =>
      work(manager),
    ),
  } as unknown as DataSource);
  const file = Buffer.from('xlsx');

  beforeEach(() => {
    jest.clearAllMocks();
    manager.find.mockResolvedValue([]);
  });

  describe('preview', () => {
    it('splits column A into valid and invalid words', async () => {
      jest
        .mocked(readSheet)
        .mockResolvedValue([
          ['Từ cấm', 'cột B'],
          ['Đồ Ngu', 'cột B'],
          [null],
          ['đồ ngu!'],
          ['mất dạy'],
          ['mất dạy'],
          [123],
          ['a'.repeat(50)],
          ['b'.repeat(51)],
          ['b'.repeat(51)],
        ] as never);
      manager.find.mockResolvedValue([{ word: 'mất dạy' }]);

      await expect(service.preview(file)).resolves.toEqual({
        validWords: ['đồ ngu', '123', 'a'.repeat(50)],
        invalidWords: [
          { word: 'đồ ngu', reason: 'in_file' },
          { word: 'mất dạy', reason: 'in_database' },
          { word: 'b'.repeat(51), reason: 'too_long' },
        ],
      });
      expect(writeSystemLog).not.toHaveBeenCalled();
    });

    it('rejects a missing file', async () => {
      await expect(service.preview(undefined)).rejects.toMatchObject({
        code: ERRORS.BANNED_WORDS_FILE_INVALID.code,
      });
    });

    it('rejects a file that is not .xlsx', async () => {
      jest.mocked(readSheet).mockRejectedValue(new Error('not a zip'));

      await expect(service.preview(file)).rejects.toMatchObject({
        code: ERRORS.BANNED_WORDS_FILE_INVALID.code,
      });
    });

    it.each([
      ['BANNED_WORDS_FILE_EMPTY', [['Từ cấm'], [null, 'cột B'], ['!!!']]],
      [
        'BANNED_WORDS_TOO_MANY',
        [['Từ cấm'], ...Array.from({ length: 2001 }, (_, i) => [`w${i}`])],
      ],
      ['BANNED_WORDS_FILE_WRONG_TEMPLATE', [['đồ ngu'], ['mất dạy']]],
      ['BANNED_WORDS_FILE_WRONG_TEMPLATE', [[null, 'Từ cấm'], ['đồ ngu']]],
      ['BANNED_WORDS_FILE_WRONG_TEMPLATE', []],
    ] as const)('rejects with %s', async (error, rows) => {
      jest.mocked(readSheet).mockResolvedValue(rows as never);

      await expect(service.preview(file)).rejects.toMatchObject({
        code: ERRORS[error].code,
      });
    });
  });

  describe('create', () => {
    it('inserts unique words and logs only the ones really added', async () => {
      insertBuilder.execute.mockResolvedValue({
        raw: [{ id: 'id-1', word: 'đồ ngu' }],
      });

      await expect(
        service.create('mod-1', { words: ['đồ ngu', 'a', 'đồ ngu', ''] }),
      ).resolves.toEqual({ added: 1 });

      expect(insertBuilder.values).toHaveBeenCalledWith([
        { word: 'a' },
        { word: 'đồ ngu' },
      ]);
      expect(insertBuilder.orIgnore).toHaveBeenCalled();
      expect(writeSystemLog).toHaveBeenCalledWith(manager, 'mod-1', [
        {
          actionType: SystemActionType.BANNED_WORD_CREATION,
          targetId: 'id-1',
          targetName: 'đồ ngu',
          note: '',
        },
      ]);
    });

    it('writes no log when every word already exists', async () => {
      insertBuilder.execute.mockResolvedValue({ raw: [] });

      await expect(
        service.create('mod-1', { words: ['đồ ngu'] }),
      ).resolves.toEqual({ added: 0 });
      expect(writeSystemLog).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    it('deletes the word and logs it', async () => {
      manager.findOne.mockResolvedValue({ id: 'id-1', word: 'đồ ngu' });

      await expect(service.remove('mod-1', 'id-1')).resolves.toEqual({});
      expect(manager.delete).toHaveBeenCalledWith(BannedWord, { id: 'id-1' });
      expect(writeSystemLog).toHaveBeenCalledWith(manager, 'mod-1', {
        actionType: SystemActionType.BANNED_WORD_DELETION,
        targetId: 'id-1',
        targetName: 'đồ ngu',
        note: '',
      });
    });

    it('throws NOT_FOUND when the word is gone', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.remove('mod-1', 'id-1')).rejects.toMatchObject({
        code: ERRORS.NOT_FOUND.code,
      });
      expect(manager.delete).not.toHaveBeenCalled();
    });
  });
});
