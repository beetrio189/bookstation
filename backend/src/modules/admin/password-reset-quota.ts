import Redis from 'ioredis';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';

const WINDOW_SECONDS = 24 * 60 * 60;

const buildKey = (target: string) => `admin:password-reset-quota:${target}`;

/**
 * Giới hạn số lần admin đặt lại mật khẩu cho một tài khoản đích (NXB, biên tập viên):
 * limit lần mỗi 24 giờ (settings password_reset_daily_limit), tính chung mọi IP và mọi người làm (chống KDV cố tình đăng
 * xuất NXB liên tục). Đếm trước khi làm; lần nào thất bại thì trả lại lượt.
 */
export class PasswordResetQuota {
  constructor(private readonly redis: Redis) {}

  async take(target: string, limit: number): Promise<void> {
    const key = buildKey(target);
    const count = await this.redis.incr(key);

    if (count === 1) {
      await this.redis.expire(key, WINDOW_SECONDS);
    }

    if (count > limit) {
      throw new AppException(ERRORS.PASSWORD_RESET_LIMIT);
    }
  }

  async giveBack(target: string): Promise<void> {
    await this.redis.decr(buildKey(target));
  }
}
