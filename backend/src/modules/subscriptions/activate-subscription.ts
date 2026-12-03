import { EntityManager } from 'typeorm';
import { SubscriptionStatus } from '../../utils/enums/subscription-status.enum';
import { Subscription } from './entities/subscription.entity';

/**
 * Kích hoạt gói hẹn đã tới giờ. Còn gói active thì kết thúc gói đó trước; gói đó còn
 * hạn thì cắt về lúc gói mới bắt đầu. Nơi gọi phải khóa dòng publishers trước.
 * Dùng chung cho API (cấp / sửa gói về bây giờ) và job sync-subscriptions.
 */
export const activateSubscription = async (
  manager: EntityManager,
  id: string,
): Promise<void> => {
  const subscription = await manager.findOneByOrFail(Subscription, { id });

  const active = await manager.findOne(Subscription, {
    where: {
      publisherId: subscription.publisherId!,
      status: SubscriptionStatus.ACTIVE,
    },
  });

  if (active) {
    await manager.update(Subscription, active.id, {
      status: SubscriptionStatus.ENDED,
      periodEndsAt:
        active.periodEndsAt > subscription.periodStartsAt
          ? subscription.periodStartsAt
          : active.periodEndsAt,
    });
  }

  await manager.update(Subscription, id, {
    status:
      subscription.periodEndsAt <= new Date()
        ? SubscriptionStatus.ENDED
        : SubscriptionStatus.ACTIVE,
  });
};
