import Redis from 'ioredis';
import { DataSource, QueryFailedError } from 'typeorm';
import { CoverQueueService } from '../../../src/modules/cover/cover-queue.service';
import { Editor } from '../../../src/modules/publishers/entities/editor.entity';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { PublisherProfileService } from '../../../src/modules/publishers/publisher-profile.service';
import { SystemLog } from '../../../src/modules/system-logs/entities/system-log.entity';
import { PublisherStatus } from '../../../src/utils/enums/publisher-status.enum';
import { SystemActionType } from '../../../src/utils/enums/system-action-type.enum';
import { AppException } from '../../../src/utils/errors/app.exception';
import { ERRORS } from '../../../src/utils/errors/errors';

const LOGO_OLD =
  'bookstation/publisher-logos/00000000-0000-4000-8000-000000000001';
const LOGO_NEW =
  'bookstation/publisher-logos/00000000-0000-4000-8000-000000000002';
const BANNER_A =
  'bookstation/publisher-banners/00000000-0000-4000-8000-00000000000a';
const BANNER_B =
  'bookstation/publisher-banners/00000000-0000-4000-8000-00000000000b';
const BANNER_C =
  'bookstation/publisher-banners/00000000-0000-4000-8000-00000000000c';

const PROFILE = {
  id: 'pub-1',
  slug: 'nha-nam',
  name: 'Nhã Nam',
  description: null,
  logoPublicId: null,
  banners: [],
  themeColor: '#FDECEC',
  status: PublisherStatus.SUSPENDED,
};

describe('PublisherProfileService', () => {
  const queryBuilder = {
    innerJoin: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    getRawOne: jest.fn(),
    getRawMany: jest.fn(),
  };
  const manager = {
    createQueryBuilder: jest.fn(() => queryBuilder),
    findOneBy: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    save: jest.fn(),
    insert: jest.fn(),
  };
  const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
  const coverQueueService = { enqueueDestroy: jest.fn() };
  const service = new PublisherProfileService(
    {
      manager,
      transaction: (work: (m: typeof manager) => unknown) => work(manager),
    } as unknown as DataSource,
    redis as unknown as Redis,
    coverQueueService as unknown as CoverQueueService,
  );

  const publisherOf = () => ({
    id: 'pub-1',
    publisherName: 'Nhã Nam',
    slug: 'nha-nam',
    description: 'Cũ' as string | null,
    logoPublicId: LOGO_OLD as string | null,
    banners: [BANNER_A, BANNER_B],
    themeColor: null as string | null,
  });

  const DTO = {
    name: 'Nhã Nam',
    description: 'Cũ',
    logoPublicId: LOGO_OLD,
    banners: [BANNER_A, BANNER_B],
    note: '',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    queryBuilder.getRawOne.mockResolvedValue(PROFILE);
    queryBuilder.getRawMany.mockResolvedValue([]);
    manager.findOneBy.mockImplementation((entity: unknown) =>
      entity === Editor ? { publisherId: 'pub-1' } : null,
    );
    manager.findOne.mockResolvedValue(publisherOf());
    manager.findOneOrFail.mockResolvedValue({ name: 'Biên tập viên' });
    manager.save.mockResolvedValue(undefined);
    redis.get.mockResolvedValue('pub-1');
    redis.set.mockResolvedValue('OK');
  });

  describe('get', () => {
    it('returns the profile of the publisher the editor belongs to', async () => {
      await expect(service.get('user-1')).resolves.toEqual(PROFILE);
      expect(queryBuilder.innerJoin).toHaveBeenCalledWith(
        Editor,
        'editor',
        'editor.publisher_id = publisher.id',
      );
      expect(queryBuilder.where).toHaveBeenCalledWith(
        'editor.user_id = :userId',
        { userId: 'user-1' },
      );
    });

    it('throws 404 when the user is not an editor of any publisher', async () => {
      queryBuilder.getRawOne.mockResolvedValue(undefined);

      await expect(service.get('user-1')).rejects.toMatchObject({
        constructor: AppException,
        code: 1003,
      });
    });
  });

  describe('upload signatures', () => {
    it('signs a padded square logo and stores a one-hour ticket for the publisher', async () => {
      const signed = await service.requestLogoUpload('user-1');

      expect(signed.publicId).toMatch(
        /^bookstation\/publisher-logos\/[0-9a-f-]{36}$/,
      );
      expect(signed.transformation).toBe(
        'c_pad,b_transparent,w_640,h_640,f_png',
      );
      expect(signed.allowedFormats).toBe('jpg,png,webp');
      expect(redis.set).toHaveBeenCalledWith(
        `logo:${signed.publicId}`,
        'pub-1',
        'EX',
        3600,
      );
    });

    it('signs a 1920×700 banner and stores a ticket for the publisher', async () => {
      const signed = await service.requestBannerUpload('user-1');

      expect(signed.publicId).toMatch(
        /^bookstation\/publisher-banners\/[0-9a-f-]{36}$/,
      );
      expect(signed.transformation).toBe('c_fill,w_1920,h_700');
      expect(redis.set).toHaveBeenCalledWith(
        `banner:${signed.publicId}`,
        'pub-1',
        'EX',
        3600,
      );
    });

    it('does not sign when the ticket cannot be stored', async () => {
      redis.set.mockRejectedValue(new Error('Redis down'));

      await expect(service.requestBannerUpload('user-1')).rejects.toMatchObject(
        { code: ERRORS.SERVICE_UNAVAILABLE.code },
      );
    });

    it('returns 404 when the user is no longer an editor', async () => {
      manager.findOneBy.mockResolvedValue(null);

      await expect(service.requestLogoUpload('user-1')).rejects.toMatchObject({
        code: 1003,
      });
      expect(redis.set).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('still saves and logs when nothing changed, keeping the slug and images', async () => {
      await expect(service.update('user-1', DTO)).resolves.toEqual(PROFILE);

      expect(redis.get).not.toHaveBeenCalled();
      expect(queryBuilder.getRawMany).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ slug: 'nha-nam', themeColor: null }),
      );
      expect(manager.insert).toHaveBeenCalledWith(
        SystemLog,
        expect.objectContaining({
          actionType: SystemActionType.PUBLISHER_PAGE_UPDATE,
          targetId: 'pub-1',
          targetName: 'Nhã Nam',
        }),
      );
      expect(coverQueueService.enqueueDestroy).not.toHaveBeenCalled();
    });

    it('renames with a free slug, swaps images and destroys the removed ones', async () => {
      queryBuilder.getRawMany.mockResolvedValue([{ slug: 'nha-xuat-ban-moi' }]);

      await service.update('user-1', {
        name: 'Nhà xuất bản Mới',
        description: '',
        logoPublicId: LOGO_NEW,
        banners: [BANNER_C, BANNER_A],
        themeColor: '#E6F0FB',
        note: 'Đổi tên',
      });

      expect(redis.get).toHaveBeenCalledWith(`logo:${LOGO_NEW}`);
      expect(redis.get).toHaveBeenCalledWith(`banner:${BANNER_C}`);
      expect(redis.get).not.toHaveBeenCalledWith(`banner:${BANNER_A}`);
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({
          publisherName: 'Nhà xuất bản Mới',
          slug: 'nha-xuat-ban-moi-2',
          description: null,
          logoPublicId: LOGO_NEW,
          banners: [BANNER_C, BANNER_A],
          themeColor: '#E6F0FB',
        }),
      );
      expect(queryBuilder.andWhere).toHaveBeenCalledWith(
        'publisher.id <> :exceptId',
        { exceptId: 'pub-1' },
      );
      expect(manager.insert).toHaveBeenCalledWith(
        SystemLog,
        expect.objectContaining({
          targetName: 'Nhà xuất bản Mới',
          note: 'Đổi tên',
        }),
      );
      expect(redis.del).toHaveBeenCalledWith(`logo:${LOGO_NEW}`);
      expect(redis.del).toHaveBeenCalledWith(`banner:${BANNER_C}`);
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(LOGO_OLD);
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(BANNER_B);
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledTimes(2);
    });

    it('rejects a new logo without a ticket of this publisher', async () => {
      redis.get.mockResolvedValue('pub-other');

      await expect(
        service.update('user-1', { ...DTO, logoPublicId: LOGO_NEW }),
      ).rejects.toMatchObject({ code: ERRORS.INVALID_LOGO.code });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('rejects a new banner without a ticket', async () => {
      redis.get.mockResolvedValue(null);

      await expect(
        service.update('user-1', { ...DTO, banners: [BANNER_C] }),
      ).rejects.toMatchObject({ code: ERRORS.INVALID_BANNER.code });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('removing the logo and every banner destroys them without checking tickets', async () => {
      await service.update('user-1', {
        name: 'Nhã Nam',
        banners: [],
        note: '',
      });

      expect(redis.get).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ logoPublicId: null, banners: [] }),
      );
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(LOGO_OLD);
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(BANNER_A);
      expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(BANNER_B);
    });

    it('maps a slug unique violation to PUBLISHER_SLUG_CONFLICT', async () => {
      manager.save.mockRejectedValue(
        Object.assign(new QueryFailedError('UPDATE', [], new Error('dup')), {
          driverError: { code: '23505' },
          code: '23505',
        }),
      );

      await expect(
        service.update('user-1', { ...DTO, name: 'Tên mới' }),
      ).rejects.toMatchObject({ code: ERRORS.PUBLISHER_SLUG_CONFLICT.code });
      expect(coverQueueService.enqueueDestroy).not.toHaveBeenCalled();
    });

    it('locks the publisher row', async () => {
      await service.update('user-1', DTO);

      expect(manager.findOne).toHaveBeenCalledWith(Publisher, {
        where: { id: 'pub-1' },
        lock: { mode: 'pessimistic_write' },
      });
    });
  });
});
