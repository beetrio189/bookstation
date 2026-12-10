import { Inject, Injectable, Logger } from '@nestjs/common';
import { Request } from 'express';
import Redis from 'ioredis';
import { isbot } from 'isbot';
import { PageViewTargetType } from '../../utils/enums/page-view-target-type.enum';
import { RoleCode } from '../../utils/enums/role-code.enum';
import { AuthUser } from '../../utils/types/auth-user';
import { REDIS_CLIENT } from '../redis/redis.module';
import { PAGE_VIEW_COUNT_PREFIX } from './page-views.constants';

const VISIT_WINDOW_SECONDS = 30 * 60;

export const vietnamDate = (at: Date) =>
  at.toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

/**
 * Đếm lượt xem trang sách / trang NXB (gọi trong GET công khai sau khi lấy dữ liệu
 * thành công). Chỉ đếm độc giả và khách; bỏ qua tài khoản NXB, BTV, admin, KDV và bot.
 * Chỉ ghi Redis, job đổ xuống page_views mỗi 6 tiếng.
 */
@Injectable()
export class PageViewsService {
  private readonly logger = new Logger(PageViewsService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Không chờ Redis: lỗi (hoặc Redis treo) chỉ ghi log, không làm chậm/hỏng GET
   */
  record(
    targetType: PageViewTargetType,
    targetId: string,
    user: AuthUser | undefined,
    request: Request,
  ): void {
    if (user && user.role !== RoleCode.READER) {
      return;
    }

    const userAgent = request.headers['user-agent'];

    if (!userAgent || isbot(userAgent)) {
      return;
    }

    const visitor = user ? `u:${user.id}` : request.ip && `ip:${request.ip}`;

    if (!visitor) {
      return;
    }

    void this.count(targetType, targetId, visitor).catch((error: unknown) =>
      this.logger.error(`Không đếm được lượt xem: ${String(error)}`),
    );
  }

  private async count(
    targetType: PageViewTargetType,
    targetId: string,
    visitor: string,
  ): Promise<void> {
    const isNewVisit = await this.redis.set(
      `pv:seen:${targetType}:${targetId}:${visitor}`,
      '1',
      'EX',
      VISIT_WINDOW_SECONDS,
      'NX',
    );

    if (isNewVisit !== 'OK') {
      return;
    }

    await this.redis.hincrby(
      `${PAGE_VIEW_COUNT_PREFIX}${vietnamDate(new Date())}`,
      `${targetType}:${targetId}`,
      1,
    );
  }
}
