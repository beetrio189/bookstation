import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { CoverQueueService } from '../../../src/modules/cover/cover-queue.service';
import { UserProfileService } from '../../../src/modules/users/user-profile.service';
import { UsersService } from '../../../src/modules/users/users.service';
import { ERRORS } from '../../../src/utils/errors/errors';

describe('UserProfileService', () => {
  const manager = { findOne: jest.fn(), save: jest.fn() };
  const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
  const coverQueueService = { enqueueDestroy: jest.fn() };
  const usersService = { getProfile: jest.fn() };
  const service = new UserProfileService(
    {
      transaction: (work: (m: typeof manager) => unknown) => work(manager),
    } as unknown as DataSource,
    redis as unknown as Redis,
    coverQueueService as unknown as CoverQueueService,
    usersService as unknown as UsersService,
  );
  const userOf = () => ({
    id: 'user-1',
    name: 'An',
    bio: 'Cũ' as string | null,
    avatarPublicId: 'old' as string | null,
  });

  beforeEach(() => {
    jest.resetAllMocks();
    manager.findOne.mockResolvedValue(userOf());
    usersService.getProfile.mockResolvedValue({ id: 'user-1' });
  });

  it('saves the new avatar with a valid ticket and destroys the old one', async () => {
    redis.get.mockResolvedValue('user-1');

    await expect(
      service.update('user-1', {
        name: 'Bình',
        bio: '',
        avatarPublicId: 'new',
      }),
    ).resolves.toEqual({ id: 'user-1' });
    expect(manager.save).toHaveBeenCalledWith({
      id: 'user-1',
      name: 'Bình',
      bio: null,
      avatarPublicId: 'new',
      updatedAt: expect.any(Date) as Date,
    });
    expect(redis.del).toHaveBeenCalledWith('avatar:new');
    expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith('old');
  });

  it('signs an upload and stores a one-hour ticket for the user', async () => {
    const signed = await service.requestAvatarUpload('user-1');

    expect(signed.publicId).toMatch(/^bookstation\/avatars\/[0-9a-f-]{36}$/);
    expect(signed.transformation).toBe('c_fill,w_640,h_640');
    expect(redis.set).toHaveBeenCalledWith(
      `avatar:${signed.publicId}`,
      'user-1',
      'EX',
      3600,
    );
  });

  it('does not sign when the ticket cannot be stored', async () => {
    redis.set.mockRejectedValue(new Error('Redis down'));

    await expect(service.requestAvatarUpload('user-1')).rejects.toMatchObject({
      code: ERRORS.SERVICE_UNAVAILABLE.code,
    });
  });

  it('keeps the current avatar without asking for a ticket', async () => {
    await service.update('user-1', {
      name: 'Bình',
      bio: 'Cũ',
      avatarPublicId: 'old',
    });

    expect(redis.get).not.toHaveBeenCalled();
    expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(null);
  });

  it('removes the avatar when it is not sent', async () => {
    await service.update('user-1', { name: 'An', bio: 'Cũ' });

    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ avatarPublicId: null }),
    );
    expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith('old');
  });

  it.each([null, 'user-2'])(
    'rejects an avatar whose ticket belongs to %s',
    async (owner) => {
      redis.get.mockResolvedValue(owner);

      await expect(
        service.update('user-1', { name: 'An', avatarPublicId: 'new' }),
      ).rejects.toMatchObject({ code: ERRORS.INVALID_AVATAR.code });
      expect(manager.save).not.toHaveBeenCalled();
      expect(coverQueueService.enqueueDestroy).not.toHaveBeenCalled();
    },
  );

  it('still saves when nothing changed, without checking a ticket or deleting the avatar', async () => {
    await expect(
      service.update('user-1', {
        name: 'An',
        bio: 'Cũ',
        avatarPublicId: 'old',
      }),
    ).resolves.toEqual({ id: 'user-1' });
    expect(redis.get).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'An', bio: 'Cũ', avatarPublicId: 'old' }),
    );
    expect(coverQueueService.enqueueDestroy).toHaveBeenCalledWith(null);
  });
});
