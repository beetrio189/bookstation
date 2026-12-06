import { Inject, Injectable, Logger } from '@nestjs/common';
import Redis from 'ioredis';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import { isUniqueViolation } from '../../utils/database-errors';
import { PublisherStatus } from '../../utils/enums/publisher-status.enum';
import { SystemActionType } from '../../utils/enums/system-action-type.enum';
import { AppException } from '../../utils/errors/app.exception';
import { ErrorDefinition, ERRORS } from '../../utils/errors/errors';
import { nextFreeSlug, slugify } from '../../utils/slug';
import { writeSystemLog } from '../admin/write-system-log';
import {
  ImageUploadSignature,
  signBannerUpload,
  signLogoUpload,
} from '../cover/cover';
import {
  bannerPublicId,
  bannerTicketKey,
  COVER_TICKET_TTL_SECONDS,
  logoPublicId,
  logoTicketKey,
} from '../cover/cover.constants';
import { CoverQueueService } from '../cover/cover-queue.service';
import { REDIS_CLIENT } from '../redis/redis.module';
import { PublisherProfileDto } from './dto/publisher-profile.dto';
import { Editor } from './entities/editor.entity';
import { Publisher } from './entities/publisher.entity';
import { findPublisherId } from './find-publisher-id';

export interface PublisherProfile {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  logoPublicId: string | null;
  banners: string[];
  themeColor: string | null;
  status: PublisherStatus;
}

@Injectable()
export class PublisherProfileService {
  private readonly logger = new Logger(PublisherProfileService.name);

  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly coverQueueService: CoverQueueService,
  ) {}

  /**
   * Thông tin trang công khai của NXB mà user này là biên tập viên. NXB bị đình chỉ vẫn
   * xem được (status cho FE báo trang đang ẩn với độc giả). Không thấy → 404.
   */
  async get(userId: string): Promise<PublisherProfile> {
    const publisher = await this.dataSource.manager
      .createQueryBuilder(Publisher, 'publisher')
      .innerJoin(Editor, 'editor', 'editor.publisher_id = publisher.id')
      .select('publisher.id', 'id')
      .addSelect('publisher.slug', 'slug')
      .addSelect('publisher.publisher_name', 'name')
      .addSelect('publisher.description', 'description')
      .addSelect('publisher.logo_public_id', 'logoPublicId')
      .addSelect('publisher.banners', 'banners')
      .addSelect('publisher.theme_color', 'themeColor')
      .addSelect('publisher.status', 'status')
      .where('editor.user_id = :userId', { userId })
      .getRawOne<PublisherProfile>();

    if (!publisher) {
      throw new AppException(ERRORS.NOT_FOUND);
    }

    return publisher;
  }

  /**
   * Chữ ký để FE tải logo thẳng lên Cloudinary; vé logo:<public_id> → publishers.id (1 giờ)
   * nên biên tập viên nào của NXB này cũng lưu được. Không ghi được vé thì không trả chữ ký.
   */
  async requestLogoUpload(userId: string): Promise<ImageUploadSignature> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );
    const publicId = logoPublicId(randomUUID());

    await this.writeTicket(logoTicketKey(publicId), publisherId);

    return signLogoUpload(publicId);
  }

  /** Như logo, vé banner:<public_id>; đủ 5 banner hay chưa thì lúc lưu mới kiểm tra */
  async requestBannerUpload(userId: string): Promise<ImageUploadSignature> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );
    const publicId = bannerPublicId(randomUUID());

    await this.writeTicket(bannerTicketKey(publicId), publisherId);

    return signBannerUpload(publicId);
  }

  /**
   * Sửa trang NXB (gửi đủ trường), luôn lưu và ghi log publisher_page_update kể cả khi
   * không đổi gì. Khóa dòng NXB; đổi tên thì slug sinh lại (link cũ hỏng, chấp nhận).
   * Logo/banner mới phải có vé của đúng NXB này. Ảnh bị thay hoặc bỏ xóa qua job sau commit.
   */
  async update(
    userId: string,
    dto: PublisherProfileDto,
  ): Promise<PublisherProfile> {
    const publisherId = await findPublisherId(
      this.dataSource.manager,
      userId,
      false,
    );
    const description = dto.description || null;
    const logo = dto.logoPublicId ?? null;
    const themeColor = dto.themeColor ?? null;

    let removedImages: string[];

    try {
      removedImages = await this.dataSource.transaction(async (manager) => {
        const publisher = await manager.findOne(Publisher, {
          where: { id: publisherId },
          lock: { mode: 'pessimistic_write' },
        });

        if (!publisher) {
          throw new AppException(ERRORS.NOT_FOUND);
        }

        const oldLogo = publisher.logoPublicId;
        const oldBanners = publisher.banners;

        if (logo && logo !== oldLogo) {
          await this.assertTicket(
            logoTicketKey(logo),
            publisherId,
            ERRORS.INVALID_LOGO,
          );
        }

        for (const banner of dto.banners) {
          if (!oldBanners.includes(banner)) {
            await this.assertTicket(
              bannerTicketKey(banner),
              publisherId,
              ERRORS.INVALID_BANNER,
            );
          }
        }

        if (dto.name !== publisher.publisherName) {
          publisher.slug = await this.freeSlug(manager, dto.name, publisherId);
        }

        publisher.publisherName = dto.name;
        publisher.description = description;
        publisher.logoPublicId = logo;
        publisher.banners = dto.banners;
        publisher.themeColor = themeColor;
        publisher.updatedAt = new Date();
        await manager.save(publisher);

        await writeSystemLog(manager, userId, {
          actionType: SystemActionType.PUBLISHER_PAGE_UPDATE,
          targetId: publisherId,
          targetName: dto.name,
          note: dto.note,
        });

        return [
          ...(oldLogo && oldLogo !== logo ? [oldLogo] : []),
          ...oldBanners.filter((banner) => !dto.banners.includes(banner)),
        ];
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppException(ERRORS.PUBLISHER_SLUG_CONFLICT);
      }

      throw error;
    }

    if (logo) {
      await this.deleteTicket(logoTicketKey(logo));
    }

    for (const banner of dto.banners) {
      await this.deleteTicket(bannerTicketKey(banner));
    }

    for (const publicId of removedImages) {
      await this.coverQueueService.enqueueDestroy(publicId);
    }

    return this.get(userId);
  }

  /** Slug unique trên toàn bảng publishers: base, base-2... (bỏ qua slug của chính NXB này) */
  private async freeSlug(
    manager: EntityManager,
    name: string,
    exceptId: string,
  ): Promise<string> {
    const base = slugify(name, 'nha-xuat-ban');
    const taken = await manager
      .createQueryBuilder(Publisher, 'publisher')
      .select('publisher.slug', 'slug')
      .where('publisher.slug ~ :pattern', { pattern: `^${base}(-[0-9]+)?$` })
      .andWhere('publisher.id <> :exceptId', { exceptId })
      .getRawMany<{ slug: string }>();

    return nextFreeSlug(
      base,
      taken.map(({ slug }) => slug),
    );
  }

  private async writeTicket(key: string, publisherId: string): Promise<void> {
    try {
      await this.redis.set(key, publisherId, 'EX', COVER_TICKET_TTL_SECONDS);
    } catch (error) {
      throw new AppException(ERRORS.SERVICE_UNAVAILABLE, undefined, error);
    }
  }

  private async assertTicket(
    key: string,
    publisherId: string,
    invalid: ErrorDefinition,
  ): Promise<void> {
    let owner: string | null;

    try {
      owner = await this.redis.get(key);
    } catch (error) {
      throw new AppException(ERRORS.SERVICE_UNAVAILABLE, undefined, error);
    }

    if (owner !== publisherId) {
      throw new AppException(invalid);
    }
  }

  private async deleteTicket(key: string): Promise<void> {
    try {
      await this.redis.del(key);
    } catch (error) {
      this.logger.error(
        `Không xóa được vé ảnh ${key}: ${(error as Error).message}`,
      );
    }
  }
}
