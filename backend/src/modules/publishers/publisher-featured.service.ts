import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { BOOK_CARD_COLUMNS, BookCard, toBookCard } from '../books/book-card';
import { Book } from '../books/entities/book.entity';
import { REDIS_CLIENT } from '../redis/redis.module';
import { SettingsService } from '../settings/settings.service';
import { BookStatus } from '../../utils/enums/book-status.enum';
import { ACTIVE_PERIOD } from '../subscriptions/plan-subscribers';
import { Publisher } from './entities/publisher.entity';

export const FEATURED_PUBLISHER_CACHE_KEY = 'home:featured-publisher';
// Khớp HOME_ROW_SIZE ở FE (trang chủ hiện 6 sách mỗi hàng)
const BOOKS_LIMIT = 6;

export interface FeaturedPublisher {
  publisher?: {
    id: string;
    name: string;
    slug: string;
    logoPublicId: string | null;
  };
  books?: BookCard[];
}

/**
 * NXB đủ điều kiện lên hàng "Sách mới từ NXB …": đang có gói trả phí còn hiệu lực
 * (gói Free không có dòng subscriptions), không bị đình chỉ, có ít nhất 1 sách không bị ẩn.
 * NXB bị khóa vẫn được lên (khóa chỉ chặn đăng nhập).
 */
const ELIGIBLE = `
  WHERE p.status = 'active'
    AND EXISTS (SELECT 1 FROM subscriptions s WHERE s.publisher_id = p.id AND ${ACTIVE_PERIOD})
    AND EXISTS (SELECT 1 FROM books b WHERE b.publisher_id = p.id AND b.status = 'active')`;

@Injectable()
export class PublisherFeaturedService {
  private readonly logger = new Logger(PublisherFeaturedService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly settingsService: SettingsService,
  ) {}

  async get(): Promise<FeaturedPublisher> {
    const cachedId = await this.readCache();

    if (cachedId) {
      const publisher = await this.findEligible(cachedId);

      if (publisher) {
        return { publisher, books: await this.newestBooks(publisher.id) };
      }

      await this.redis.del(FEATURED_PUBLISHER_CACHE_KEY).catch(() => undefined);
    }

    const pickedId = await this.drawPublisherId();

    if (!pickedId) {
      return {};
    }

    const picked = await this.dataSource.manager.findOne(Publisher, {
      select: { id: true, publisherName: true, slug: true, logoPublicId: true },
      where: { id: pickedId },
    });

    if (!picked) {
      return {};
    }

    // Giữ NXB này trong số phút KDV cài (settings featured_publisher_cache_minutes)
    const keepMinutes = await this.settingsService.get(
      'featuredPublisherCacheMinutes',
    );

    await this.redis
      .set(FEATURED_PUBLISHER_CACHE_KEY, picked.id, 'EX', keepMinutes * 60)
      .catch((error: Error) =>
        this.logger.error(`Không lưu được NXB nổi bật: ${error.message}`),
      );

    return {
      publisher: {
        id: picked.id,
        name: picked.publisherName,
        slug: picked.slug,
        logoPublicId: picked.logoPublicId,
      },
      books: await this.newestBooks(picked.id),
    };
  }

  private async readCache(): Promise<string | null> {
    try {
      return await this.redis.get(FEATURED_PUBLISHER_CACHE_KEY);
    } catch (error) {
      this.logger.error(
        `Không đọc được NXB nổi bật: ${(error as Error).message}`,
      );
      return null;
    }
  }

  private async findEligible(
    id: string,
  ): Promise<FeaturedPublisher['publisher'] | undefined> {
    const [row] = await this.dataSource.query<
      NonNullable<FeaturedPublisher['publisher']>[]
    >(
      `SELECT p.id, p.publisher_name AS name, p.slug, p.logo_public_id AS "logoPublicId"
       FROM publishers p ${ELIGIBLE} AND p.id = $1`,
      [id],
    );

    return row;
  }

  /**
   * Bốc thăm theo trọng số (featured_weight của lần cấp gói đang hiệu lực; mỗi NXB có
   * tối đa 1 vì mua gói mới thì kết thúc gói cũ ngay):
   * xếp vé các NXB nối tiếp nhau, bốc một vé trong [0, tổng), NXB đầu tiên có
   * số vé cộng dồn vượt qua vé đó trúng → xác suất = trọng số / tổng trọng số.
   */
  private async drawPublisherId(): Promise<string | undefined> {
    const rows = await this.dataSource.query<{ id: string; weight: number }[]>(
      `SELECT p.id, s.featured_weight AS weight
       FROM publishers p
       JOIN subscriptions s ON s.publisher_id = p.id AND ${ACTIVE_PERIOD}
       WHERE p.status = 'active'
         AND EXISTS (SELECT 1 FROM books b WHERE b.publisher_id = p.id AND b.status = 'active')`,
    );
    const total = rows.reduce((sum, row) => sum + row.weight, 0);
    const ticket = Math.random() * total;
    let cum = 0;

    for (const row of rows) {
      cum += row.weight;

      if (cum > ticket) {
        return row.id;
      }
    }

    return undefined;
  }

  /** 7 sách mới nhất không bị ẩn, theo ngày quyết định xuất bản (index books (publisher_id, publishing_decision_date DESC, id DESC)); authors = tên người có role author */
  private async newestBooks(
    publisherId: string,
  ): Promise<NonNullable<FeaturedPublisher['books']>> {
    const books = await this.dataSource.manager.find(Book, {
      select: [...BOOK_CARD_COLUMNS],
      where: { publisherId, status: BookStatus.ACTIVE },
      order: { publishingDecisionDate: 'DESC', id: 'DESC' },
      take: BOOKS_LIMIT,
    });

    return books.map(toBookCard);
  }
}
