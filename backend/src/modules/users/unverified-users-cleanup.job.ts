import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SettingsService } from '../settings/settings.service';
import { UsersService } from './users.service';

const DAY_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class UnverifiedUsersCleanupJob {
  private readonly logger = new Logger(UnverifiedUsersCleanupJob.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly settingsService: SettingsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM, { timeZone: 'Asia/Ho_Chi_Minh' })
  async run(now = new Date()): Promise<void> {
    try {
      // Số ngày giữ lấy từ settings unverified_account_ttl_days (admin chỉnh)
      const ttlDays = await this.settingsService.get(
        'unverifiedAccountTtlDays',
      );
      const createdBefore = new Date(now.getTime() - ttlDays * DAY_MS);
      const count =
        await this.usersService.deleteUnverifiedLocalUsers(createdBefore);

      this.logger.log(`Đã xóa ${count} tài khoản chưa xác minh`);
    } catch (error) {
      this.logger.error(error);
    }
  }
}
