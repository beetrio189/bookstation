import { Injectable } from '@nestjs/common';
import { readSheet, type SheetData } from 'read-excel-file/node';
import { DataSource, In } from 'typeorm';
import { SearchPageQuery } from '../../utils/dto/search-page.query';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { escapeLike } from '../../utils/escape-like';
import { writeSystemLog } from '../admin/write-system-log';
import {
  BANNED_WORD_MAX_LENGTH,
  BANNED_WORDS_MAX,
} from './banned-words.constants';
import { cleanText } from './clean-text';
import { CreateBannedWordsDto } from './dto/create-banned-words.dto';
import { BannedWord } from './entities/banned-word.entity';

export interface BannedWordsPreview {
  validWords: string[];
  invalidWords: {
    word: string;
    reason: 'in_file' | 'in_database' | 'too_long';
  }[];
}

export interface BannedWordItem {
  id: string;
  word: string;
  createdAt: Date;
}

export interface BannedWordPage {
  items: BannedWordItem[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

@Injectable()
export class BannedWordsService {
  constructor(private readonly dataSource: DataSource) {}

  /**
   * Đọc cột A của sheet đầu và cho biết từ nào hợp lệ, từ nào không và vì sao. Ô A1
   * phải là tiêu đề "Từ cấm" như file mẫu, từ cấm bắt đầu ở A2. Không ghi gì vào DB.
   * Từ lặp trong file vẫn hợp lệ một lần, nên nằm ở cả hai danh sách. Mỗi từ chỉ báo
   * một lý do: quá dài, rồi đã có trong DB, rồi lặp trong file.
   */
  async preview(file: Buffer | undefined): Promise<BannedWordsPreview> {
    if (!file) {
      throw new AppException(ERRORS.BANNED_WORDS_FILE_INVALID);
    }

    let rows: SheetData;

    try {
      rows = await readSheet(file);
    } catch {
      throw new AppException(ERRORS.BANNED_WORDS_FILE_INVALID);
    }

    if (cleanText(String(rows[0]?.[0] ?? '')) !== 'từ cấm') {
      throw new AppException(ERRORS.BANNED_WORDS_FILE_WRONG_TEMPLATE);
    }

    const words = rows
      .slice(1)
      .map((row) => cleanText(String(row[0] ?? '')))
      .filter((word) => word !== '');

    if (words.length === 0) {
      throw new AppException(ERRORS.BANNED_WORDS_FILE_EMPTY);
    }

    if (words.length > BANNED_WORDS_MAX) {
      throw new AppException(ERRORS.BANNED_WORDS_TOO_MANY);
    }

    const unique = [...new Set(words)];
    const isTooLong = (word: string) => word.length > BANNED_WORD_MAX_LENGTH;
    const existing = new Set(
      (
        await this.dataSource.manager.find(BannedWord, {
          select: { word: true },
          where: { word: In(unique.filter((word) => !isTooLong(word))) },
        })
      ).map(({ word }) => word),
    );
    const repeated = new Set(
      words.filter((word, i) => words.indexOf(word) !== i),
    );

    return {
      validWords: unique.filter(
        (word) => !isTooLong(word) && !existing.has(word),
      ),
      invalidWords: unique
        .filter(
          (word) => isTooLong(word) || existing.has(word) || repeated.has(word),
        )
        .map((word) => ({
          word,
          reason: isTooLong(word)
            ? 'too_long'
            : existing.has(word)
              ? 'in_database'
              : 'in_file',
        })),
    };
  }

  /**
   * Thêm từ, từ đã có thì bỏ qua (KDV khác vừa thêm cùng từ). Mỗi từ thêm được một
   * dòng log. Sắp từ trước khi INSERT để hai lượt lưu cùng lúc không khóa chéo nhau.
   */
  async create(
    actorId: string,
    dto: CreateBannedWordsDto,
  ): Promise<{ added: number }> {
    const words = [...new Set(dto.words)].filter((word) => word !== '').sort();

    if (words.length === 0) {
      return { added: 0 };
    }

    return this.dataSource.transaction(async (manager) => {
      const result = await manager
        .createQueryBuilder()
        .insert()
        .into(BannedWord)
        .values(words.map((word) => ({ word })))
        .orIgnore()
        .returning(['id', 'word'])
        .execute();
      const added = result.raw as { id: string; word: string }[];

      if (added.length > 0) {
        await writeSystemLog(
          manager,
          actorId,
          added.map(({ id, word }) => ({
            actionType: SystemActionType.BANNED_WORD_CREATION,
            targetId: id,
            targetName: word,
            note: '',
          })),
        );
      }

      return { added: added.length };
    });
  }

  /** Lọc từ chứa q (không phân biệt dấu), xếp theo bảng chữ cái */
  async list(params: SearchPageQuery): Promise<BannedWordPage> {
    const query = this.dataSource.manager
      .createQueryBuilder(BannedWord, 'banned')
      .select('banned.id', 'id')
      .addSelect('banned.word', 'word')
      .addSelect('banned.created_at', 'createdAt');

    if (params.q) {
      query.where('f_unaccent(banned.word) ILIKE f_unaccent(:like)', {
        like: `%${escapeLike(params.q)}%`,
      });
    }

    const total = await query.clone().getCount();
    const items = await query
      .orderBy('banned.word', 'ASC')
      .offset((params.page - 1) * params.limit)
      .limit(params.limit)
      .getRawMany<BannedWordItem>();

    return {
      items,
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit),
    };
  }

  async remove(actorId: string, id: string): Promise<Record<string, never>> {
    await this.dataSource.transaction(async (manager) => {
      const banned = await manager.findOne(BannedWord, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });

      if (!banned) {
        throw new AppException(ERRORS.NOT_FOUND);
      }

      await manager.delete(BannedWord, { id });
      await writeSystemLog(manager, actorId, {
        actionType: SystemActionType.BANNED_WORD_DELETION,
        targetId: id,
        targetName: banned.word,
        note: '',
      });
    });

    return {};
  }
}
