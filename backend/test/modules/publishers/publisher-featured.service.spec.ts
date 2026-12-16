import {
  SETTING_DEFAULTS,
  type SettingName,
} from '../../../src/modules/settings/settings.constants';
import { SettingsService } from '../../../src/modules/settings/settings.service';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { Publisher } from '../../../src/modules/publishers/entities/publisher.entity';
import { PublisherFeaturedService } from '../../../src/modules/publishers/publisher-featured.service';

describe('PublisherFeaturedService', () => {
  const query = jest.fn();
  const find = jest.fn();
  const findOne = jest.fn();
  const redis = { get: jest.fn(), set: jest.fn(), del: jest.fn() };
  const settingsService = {
    get: jest.fn((name: SettingName) =>
      Promise.resolve(SETTING_DEFAULTS[name]),
    ),
  };
  const service = new PublisherFeaturedService(
    { query, manager: { find, findOne } } as unknown as DataSource,
    redis as unknown as Redis,
    settingsService as unknown as SettingsService,
  );

  // Kim Đồng 5, Trẻ 3, Nhã Nam 2, Alpha 1 → cộng dồn 5, 8, 10, 11
  const WEIGHTS = [
    { id: 'kim-dong', weight: 5 },
    { id: 'tre', weight: 3 },
    { id: 'nha-nam', weight: 2 },
    { id: 'alpha', weight: 1 },
  ];
  const publisherOf = (id: string) => ({
    id,
    name: id,
    slug: id,
    logoPublicId: null,
  });

  // Danh sách (id, weight) lấy qua query; NXB trúng lấy qua manager.findOne
  const mockDraw = (winner: string) => {
    query.mockResolvedValueOnce(WEIGHTS);
    findOne.mockResolvedValueOnce({
      id: winner,
      publisherName: winner,
      slug: winner,
      logoPublicId: null,
    });
  };

  beforeEach(() => {
    jest.resetAllMocks();
    redis.set.mockResolvedValue('OK');
    redis.del.mockResolvedValue(1);
    find.mockResolvedValue([]);
    settingsService.get.mockImplementation((name: SettingName) =>
      Promise.resolve(SETTING_DEFAULTS[name]),
    );
  });

  afterEach(() => jest.restoreAllMocks());

  it.each([
    [0, 'kim-dong'], // vé 0
    [6.1 / 11, 'tre'], // vé 6,1: 5 chưa vượt, 8 vượt
    [9.4 / 11, 'nha-nam'],
    [10.6 / 11, 'alpha'],
  ])('random %f picks %s by cumulative weight', async (random, winner) => {
    redis.get.mockResolvedValue(null);
    jest.spyOn(Math, 'random').mockReturnValue(random);
    mockDraw(winner);

    await expect(service.get()).resolves.toMatchObject({
      publisher: publisherOf(winner),
    });
    expect(findOne).toHaveBeenCalledWith(
      Publisher,
      expect.objectContaining({ where: { id: winner } }),
    );
    expect(redis.set).toHaveBeenCalledWith(
      'home:featured-publisher',
      winner,
      'EX',
      3600,
    );
  });

  it('keeps the picked publisher for the minutes set by moderators', async () => {
    settingsService.get.mockResolvedValue(15);
    redis.get.mockResolvedValue(null);
    query.mockResolvedValueOnce([{ id: 'tre', weight: 1 }]);
    findOne.mockResolvedValueOnce(publisherOf('tre'));

    await service.get();

    expect(settingsService.get).toHaveBeenCalledWith(
      'featuredPublisherCacheMinutes',
    );
    expect(redis.set).toHaveBeenCalledWith(
      'home:featured-publisher',
      'tre',
      'EX',
      900,
    );
  });

  it('uses the cached publisher while it is still eligible', async () => {
    redis.get.mockResolvedValue('tre');
    query.mockResolvedValueOnce([publisherOf('tre')]);

    await expect(service.get()).resolves.toMatchObject({
      publisher: { id: 'tre' },
    });
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('draws again when the cached publisher is no longer eligible', async () => {
    redis.get.mockResolvedValue('gone');
    jest.spyOn(Math, 'random').mockReturnValue(0);
    query.mockResolvedValueOnce([]); // NXB đang lưu không còn đủ điều kiện
    mockDraw('kim-dong');

    await expect(service.get()).resolves.toMatchObject({
      publisher: { id: 'kim-dong' },
    });
    expect(redis.del).toHaveBeenCalledWith('home:featured-publisher');
  });

  it('skips suspended publishers and hidden books', async () => {
    redis.get.mockResolvedValue(null);
    jest.spyOn(Math, 'random').mockReturnValue(0);
    mockDraw('kim-dong');

    await service.get();

    for (const [sql] of query.mock.calls as [string][]) {
      expect(sql).toContain("p.status = 'active'");
      expect(sql).toContain("b.status = 'active'");
    }
    expect(find).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        where: { publisherId: 'kim-dong', status: 'active' },
      }),
    );
  });

  it('keeps only authors from contributors', async () => {
    redis.get.mockResolvedValue('tre');
    query.mockResolvedValueOnce([publisherOf('tre')]);
    find.mockResolvedValue([
      {
        id: 'b1',
        slug: 'b1',
        title: 'B1',
        coverPublicId: null,
        contributors: [
          { name: 'Tác giả A', role: 'author' },
          { name: 'Dịch giả B', role: 'translator' },
          { name: 'Tác giả C', role: 'author' },
        ],
        ratingAvg: 4.5,
        ratingCount: 2,
      },
    ]);

    await expect(service.get()).resolves.toEqual({
      publisher: publisherOf('tre'),
      books: [
        {
          id: 'b1',
          slug: 'b1',
          title: 'B1',
          coverPublicId: null,
          authors: ['Tác giả A', 'Tác giả C'],
          ratingAvg: 4.5,
          ratingCount: 2,
        },
      ],
    });
  });

  it('returns {} when the drawn publisher was just deleted', async () => {
    redis.get.mockResolvedValue(null);
    query.mockResolvedValueOnce(WEIGHTS);
    findOne.mockResolvedValueOnce(null);

    await expect(service.get()).resolves.toEqual({});
    expect(redis.set).not.toHaveBeenCalled();
  });

  it('returns {} when no publisher is eligible', async () => {
    redis.get.mockResolvedValue(null);
    query.mockResolvedValueOnce([]);

    await expect(service.get()).resolves.toEqual({});
    expect(redis.set).not.toHaveBeenCalled();
  });
});
