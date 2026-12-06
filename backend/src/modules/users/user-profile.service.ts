import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AppException } from '../../utils/errors/app.exception';
import { ERRORS } from '../../utils/errors/errors';
import { ImageUploadSignature, signAvatarUpload } from '../cover/cover';
import { CoverQueueService } from '../cover/cover-queue.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import {
  AVATAR_TICKET_TTL_SECONDS,
  avatarPublicId,
  avatarTicketKey,
} from './avatar.constants';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { User } from './entities/user.entity';
import { UsersService } from './users.service';

@Injectable()
export class UserProfileService {
  private readonly logger = new Logger(UserProfileService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly coverQueueService: CoverQueueService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Sửa tên, giới thiệu, ảnh đại diện của mình (mọi role, không ghi log), luôn lưu kể cả không đổi. Khóa dòng user;
   * ảnh mới phải có vé cấp cho đúng user này. Ảnh cũ xóa trên Cloudinary qua job sau commit.
   */
  async update(userId: string, dto: UpdateProfileDto) {
    const bio = dto.bio || null;
    const newAvatar = dto.avatarPublicId ?? null;

    const oldAvatar = await this.dataSource.transaction(async (manager) => {
      const user = await manager.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });

      if (!user) {
        throw new AppException(ERRORS.UNAUTHENTICATED);
      }

      const before = user.avatarPublicId;

      if (newAvatar && newAvatar !== before) {
        await this.assertAvatarTicket(userId, newAvatar);
      }

      user.name = dto.name;
      user.bio = bio;
      user.avatarPublicId = newAvatar;
      user.updatedAt = new Date();
      await manager.save(user);

      return before !== newAvatar ? before : null;
    });

    if (newAvatar) {
      await this.consumeAvatarTicket(newAvatar);
    }

    await this.coverQueueService.enqueueDestroy(oldAvatar);

    return this.usersService.getProfile(userId);
  }

  /** Chữ ký để FE tải ảnh thẳng lên Cloudinary; vé ghi ảnh này cấp cho user nào, sống 1 giờ */
  async requestAvatarUpload(userId: string): Promise<ImageUploadSignature> {
    const publicId = avatarPublicId(randomUUID());

    try {
      await this.redis.set(
        avatarTicketKey(publicId),
        userId,
        'EX',
        AVATAR_TICKET_TTL_SECONDS,
      );
    } catch (error) {
      throw new AppException(ERRORS.SERVICE_UNAVAILABLE, undefined, error);
    }

    return signAvatarUpload(publicId);
  }

  private async assertAvatarTicket(
    userId: string,
    publicId: string,
  ): Promise<void> {
    let owner: string | null;

    try {
      owner = await this.redis.get(avatarTicketKey(publicId));
    } catch (error) {
      throw new AppException(ERRORS.SERVICE_UNAVAILABLE, undefined, error);
    }

    if (owner !== userId) {
      throw new AppException(ERRORS.INVALID_AVATAR);
    }
  }

  private async consumeAvatarTicket(publicId: string): Promise<void> {
    try {
      await this.redis.del(avatarTicketKey(publicId));
    } catch (error) {
      this.logger.error(
        `Không xóa được vé ảnh đại diện ${publicId}: ${(error as Error).message}`,
      );
    }
  }
}
