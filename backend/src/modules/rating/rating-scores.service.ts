import { Injectable, Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Book } from '../books/entities/book.entity';
import { MailQueueService } from '../mail/mail-queue.service';
import { Setting } from '../settings/entities/setting.entity';
import { User } from '../users/entities/user.entity';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { RatingProgress } from './rating-queue.constants';

export const RESCORE_BATCH_SIZE = 5000;
export const FIRST_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Job mỗi tuần (trung bình Bayes kiểu MangaDex):
 * 1. m = tổng sao / tổng lượt (làm tròn 2 chữ số, trong 1–5), C = số lượt trung bình
 *    mỗi sách (số nguyên ≥ 1); chỉ tính sách đã có đánh giá.
 * 2. m, C không đổi thì dừng. Đổi thì ghi settings trước (API đánh giá dùng số mới ngay),
 *    rồi tính lại rating_score theo lô 5000 sách có đánh giá, đi theo id.
 * Sách chưa có đánh giá giữ rating_score = 0. Lần thử lại có progress thì bỏ bước 1–2,
 * chạy tiếp từ lastId với đúng m, C đã ghi. Hết lượt thử thì trả m, C về số cũ để tuần
 * sau thấy m, C đổi và tính lại từ đầu (không bị kẹt điểm cũ).
 */
@Injectable()
export class RatingScoresService {
  private readonly logger = new Logger(RatingScoresService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly mailQueueService: MailQueueService,
  ) {}

  async recalculate(
    progress: RatingProgress | undefined,
    saveProgress: (progress: RatingProgress) => Promise<void>,
  ): Promise<void> {
    let current = progress;

    if (!current) {
      const next = await this.computeMAndC();

      if (!next) {
        this.logger.log('Chưa có sách nào được đánh giá, giữ nguyên m, C');
        return;
      }

      const old = await this.readMAndC();

      if (old.m === next.m && old.c === next.c) {
        this.logger.log(`m = ${next.m}, C = ${next.c} không đổi, bỏ qua`);
        return;
      }

      await this.writeMAndC(next.m, next.c);
      this.logger.log(
        `Đổi m ${old.m} → ${next.m}, C ${old.c} → ${next.c}; bắt đầu tính lại điểm`,
      );

      current = {
        m: next.m,
        c: next.c,
        oldM: old.m,
        oldC: old.c,
        lastId: FIRST_ID,
        updated: 0,
      };
      await saveProgress(current);
    }

    const startedAt = Date.now();

    while (true) {
      const batch = await this.rescoreBatch(current);

      if (!batch.lastId) {
        break;
      }

      current = {
        m: current.m,
        c: current.c,
        oldM: current.oldM,
        oldC: current.oldC,
        lastId: batch.lastId,
        updated: current.updated + batch.updated,
      };
      await saveProgress(current);
    }

    this.logger.log(
      `Đã tính lại điểm với m = ${current.m}, C = ${current.c}: sửa ${current.updated} sách trong ${Math.round((Date.now() - startedAt) / 1000)}s`,
    );
  }

  /**
   * Hết lượt thử: đã ghi m, C mới thì trả về số cũ (tuần sau tính lại từ đầu), rồi mail
   * cho mọi admin (không gửi KDV). Trả lại lỗi thì vẫn mail, ghi rõ là chưa trả được.
   */
  async giveUp(
    attempts: number,
    error: Error,
    progress: RatingProgress | undefined,
  ): Promise<void> {
    let restored = false;

    if (progress) {
      try {
        await this.writeMAndC(progress.oldM, progress.oldC);
        restored = true;
      } catch (restoreError) {
        this.logger.error(
          `Không trả được m, C về ${progress.oldM}, ${progress.oldC}: ${String(restoreError)}`,
        );
      }
    }

    const admins = await this.dataSource.manager.find(User, {
      select: { id: true, notificationEmail: true },
      where: { role: RoleCode.ADMIN },
    });
    const failedAt = new Date().toISOString();

    await this.mailQueueService.enqueueRatingRecalculateAlerts(
      admins.map(({ id, notificationEmail }) => ({
        userId: id,
        email: notificationEmail,
        failedAt,
        attempts,
        lastError: error.message,
        ...(progress && {
          progress: {
            m: progress.m,
            c: progress.c,
            oldM: progress.oldM,
            oldC: progress.oldC,
            updated: progress.updated,
            restored,
          },
        }),
      })),
    );

    this.logger.warn(
      `Job tính lại điểm lỗi ${attempts} lần${progress ? (restored ? ', đã trả m, C về cũ' : ', CHƯA trả được m, C về cũ') : ''}; đã mail ${admins.length} admin`,
    );
  }

  private async computeMAndC(): Promise<{ m: number; c: number } | null> {
    const row = await this.dataSource.manager
      .createQueryBuilder(Book, 'b')
      .select(
        'least(greatest(round(sum(b.rating_avg * b.rating_count) / sum(b.rating_count), 2), 1), 5)::float8',
        'm',
      )
      .addSelect('greatest(round(avg(b.rating_count)), 1)::int', 'c')
      .where('b.rating_count > 0')
      .getRawOne<{ m: number | null; c: number | null }>();

    if (row?.m == null || row.c == null) {
      return null;
    }

    return { m: row.m, c: row.c };
  }

  private async readMAndC(): Promise<{ m: number; c: number }> {
    const m = await this.dataSource.manager.findOneBy(Setting, {
      key: 'rating_m',
    });
    const c = await this.dataSource.manager.findOneBy(Setting, {
      key: 'rating_c',
    });

    return { m: Number(m?.value), c: Number(c?.value) };
  }

  private async writeMAndC(m: number, c: number): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.update(Setting, { key: 'rating_m' }, { value: m });
      await manager.update(Setting, { key: 'rating_c' }, { value: c });
    });
  }

  /** Một lô theo id; sách điểm không đổi thì không ghi. lastId null = hết sách */
  private async rescoreBatch(
    progress: RatingProgress,
  ): Promise<{ lastId: string | null; updated: number }> {
    const [row] = await this.dataSource.query<
      { lastId: string | null; updated: number }[]
    >(
      `WITH batch AS (
         SELECT id FROM books
         WHERE rating_count > 0 AND id > $1::uuid
         ORDER BY id
         LIMIT $2
       ), updated AS (
         UPDATE books b
         SET rating_score = round(($3::numeric * $4::int + b.rating_avg * b.rating_count) / ($4::int + b.rating_count), 2)
         FROM batch
         WHERE b.id = batch.id
           AND b.rating_score <> round(($3::numeric * $4::int + b.rating_avg * b.rating_count) / ($4::int + b.rating_count), 2)
         RETURNING b.id
       )
       SELECT (SELECT id FROM batch ORDER BY id DESC LIMIT 1) AS "lastId",
              (SELECT count(*) FROM updated)::int AS "updated"`,
      [progress.lastId, RESCORE_BATCH_SIZE, progress.m, progress.c],
    );

    return row;
  }
}
