import { EntityManager } from 'typeorm';
import { Subscription } from './entities/subscription.entity';
import { FREE_PLAN_DURATION, Plan } from './entities/plan.entity';
import { ACTIVE_PERIOD } from './plan-subscribers';

export interface CurrentLimits {
  bookLimit: number;
  editorLimit: number;
}

/**
 * Hạn mức đang áp cho NXB tại thời điểm hiện tại: kỳ đang chạy thì lấy snapshot
 * của lần cấp gói (đúng thứ đã cấp), không có kỳ thì theo gói Free hiện tại.
 * Giống cách GET /publisher/subscription tính.
 */
export const currentLimits = async (
  manager: EntityManager,
  publisherId: string,
): Promise<CurrentLimits> => {
  const paid = await manager
    .createQueryBuilder(Subscription, 's')
    .where('s.publisher_id = :publisherId', { publisherId })
    .andWhere(ACTIVE_PERIOD)
    .orderBy('s.period_ends_at', 'DESC')
    .getOne();

  const source =
    paid ??
    (await manager.findOneByOrFail(Plan, { duration: FREE_PLAN_DURATION }));

  return { bookLimit: source.bookLimit, editorLimit: source.editorLimit };
};
