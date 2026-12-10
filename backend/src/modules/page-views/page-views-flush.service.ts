import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { PageViewTargetType } from '../../utils/enums/page-view-target-type.enum';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  PAGE_VIEW_COUNT_PREFIX,
  PAGE_VIEW_SNAPSHOT_PREFIX,
} from './page-views.constants';

export const FLUSH_BATCH_SIZE = 5000;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const TARGET_TYPES = new Set<string>(Object.values(PageViewTargetType));

/**
 * Job mỗi 6 tiếng: đổ lượt xem từ Redis xuống page_views.
 * 1. Đổi tên mọi hash pv:count:<ngày> thành bản chụp pv:snap:<ngày>:<thời điểm>, lượt
 *    xem mới ghi vào hash mới nên không lẫn với số đang đổ.
 * 2. Mỗi bản chụp (kể cả bản còn sót từ lần chạy lỗi trước): UPSERT theo lô
 *    views = views + n, chỉ ghi sách / NXB còn tồn tại; rồi xóa bản chụp.
 * Chết giữa lúc COMMIT và xóa bản chụp thì lần sau cộng trùng (chấp nhận).
 */
@Injectable()
export class PageViewsFlushService {
  private readonly logger = new Logger(PageViewsFlushService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  async flush(): Promise<void> {
    const startedAt = Date.now();

    for (const key of await this.scan(`${PAGE_VIEW_COUNT_PREFIX}*`)) {
      const date = key.slice(PAGE_VIEW_COUNT_PREFIX.length);

      await this.redis
        .rename(key, `${PAGE_VIEW_SNAPSHOT_PREFIX}${date}:${startedAt}`)
        .catch(() => undefined);
    }

    let rows = 0;

    for (const snapshot of await this.scan(`${PAGE_VIEW_SNAPSHOT_PREFIX}*`)) {
      rows += await this.flushSnapshot(snapshot);
      await this.redis.del(snapshot);
    }

    this.logger.log(
      `Đổ ${rows} dòng lượt xem trong ${Date.now() - startedAt} ms`,
    );
  }

  private async scan(match: string): Promise<string[]> {
    const keys = new Set<string>();

    for await (const batch of this.redis.scanStream({ match, count: 1000 })) {
      for (const key of batch as string[]) {
        keys.add(key);
      }
    }

    return [...keys];
  }

  private async flushSnapshot(snapshot: string): Promise<number> {
    const date = snapshot.slice(PAGE_VIEW_SNAPSHOT_PREFIX.length).split(':')[0];
    const counts = await this.redis.hgetall(snapshot);
    const types: string[] = [];
    const ids: string[] = [];
    const views: number[] = [];

    for (const [field, value] of Object.entries(counts)) {
      const [type, id] = field.split(':');
      const count = Number(value);

      if (
        TARGET_TYPES.has(type) &&
        UUID_PATTERN.test(id ?? '') &&
        Number.isInteger(count) &&
        count > 0
      ) {
        types.push(type);
        ids.push(id);
        views.push(count);
      }
    }

    for (let start = 0; start < ids.length; start += FLUSH_BATCH_SIZE) {
      const end = start + FLUSH_BATCH_SIZE;

      await this.dataSource.query(
        `INSERT INTO page_views (target_type, target_id, date, views)
         SELECT v.target_type::page_view_target_type, v.target_id, $4::date, v.views
         FROM unnest($1::text[], $2::uuid[], $3::int[]) AS v(target_type, target_id, views)
         WHERE (v.target_type = 'books' AND EXISTS (SELECT 1 FROM books b WHERE b.id = v.target_id))
            OR (v.target_type = 'publishers' AND EXISTS (SELECT 1 FROM publishers p WHERE p.id = v.target_id))
         ON CONFLICT (target_type, target_id, date)
         DO UPDATE SET views = page_views.views + EXCLUDED.views`,
        [
          types.slice(start, end),
          ids.slice(start, end),
          views.slice(start, end),
          date,
        ],
      );
    }

    return ids.length;
  }
}
