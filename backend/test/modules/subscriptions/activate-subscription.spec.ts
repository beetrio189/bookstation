import { EntityManager } from 'typeorm';
import { activateSubscription } from '../../../src/modules/subscriptions/activate-subscription';
import { Subscription } from '../../../src/modules/subscriptions/entities/subscription.entity';

describe('activateSubscription', () => {
  const now = new Date('2027-05-10T00:00:00.000Z');
  const manager = {
    findOneByOrFail: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
  };
  const run = () =>
    activateSubscription(manager as unknown as EntityManager, 'sub-pro');

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now, doNotFake: ['nextTick', 'setImmediate'] });
  });

  afterEach(() => jest.useRealTimers());

  it('cuts the active subscription at the new start, then activates', async () => {
    manager.findOneByOrFail.mockResolvedValue({
      id: 'sub-pro',
      publisherId: 'pub-1',
      periodStartsAt: new Date('2027-05-10T00:00:00.000Z'),
      periodEndsAt: new Date('2027-11-10T00:00:00.000Z'),
    });
    manager.findOne.mockResolvedValue({
      id: 'sub-basic',
      periodEndsAt: new Date('2027-06-01T00:00:00.000Z'),
    });

    await run();

    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-basic', {
      status: 'ended',
      periodEndsAt: new Date('2027-05-10T00:00:00.000Z'),
    });
    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-pro', {
      status: 'active',
    });
  });

  it('still cuts the active one but ends a scheduled one already past its end (job late)', async () => {
    manager.findOneByOrFail.mockResolvedValue({
      id: 'sub-pro',
      publisherId: 'pub-1',
      periodStartsAt: new Date('2027-04-01T00:00:00.000Z'),
      periodEndsAt: new Date('2027-05-01T00:00:00.000Z'),
    });
    manager.findOne.mockResolvedValue({
      id: 'sub-basic',
      periodEndsAt: new Date('2027-06-01T00:00:00.000Z'),
    });

    await run();

    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-basic', {
      status: 'ended',
      periodEndsAt: new Date('2027-04-01T00:00:00.000Z'),
    });
    expect(manager.update).toHaveBeenCalledWith(Subscription, 'sub-pro', {
      status: 'ended',
    });
  });
});
