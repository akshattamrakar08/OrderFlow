import { OUTBOX_EVENT_TYPE, RESOURCE_TYPE } from '@datastore';
import { InMemoryMessageBroker } from '../messaging/brokers/in-memory-message-broker';
import { QUEUE } from '../messaging/enums/messaging.enum';
import { EVENT_ROUTES } from './event-routes';
import { OutboxPublisher } from './outbox-publisher.service';

const EVENT = {
  id: 1,
  type: OUTBOX_EVENT_TYPE.USER_REGISTERED,
  resourceType: RESOURCE_TYPE.USER_IDENTITY,
  resourceId: 9,
  payload: { code: '123456' },
};

function setup() {
  const broker = new InMemoryMessageBroker();
  const outboxEvents = {
    getPending: jest.fn().mockResolvedValue([EVENT]),
    markPublished: jest.fn().mockResolvedValue(true),
    recordFailure: jest.fn().mockResolvedValue(undefined),
  };
  const actors = { getActorId: jest.fn().mockResolvedValue(77) };
  const publisher = new OutboxPublisher(
    { dao: { outboxEvents } } as never,
    { messaging: { publishIntervalSeconds: 0 } } as never,
    broker,
    actors as never,
  );
  return { broker, outboxEvents, publisher };
}

describe('OutboxPublisher', () => {
  it('puts a pointer to each event on its queue and marks it published', async () => {
    const { broker, outboxEvents, publisher } = setup();
    expect(await publisher.publish()).toBe(1);
    const [message] = await broker.receive(QUEUE.NOTIFICATION, { maxMessages: 1, waitSeconds: 0 });
    expect(JSON.parse(message.body)).toEqual({
      eventId: 1,
      type: OUTBOX_EVENT_TYPE.USER_REGISTERED,
      resourceType: RESOURCE_TYPE.USER_IDENTITY,
      resourceId: 9,
    });
    expect(message.body).not.toContain('123456');
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(1, 77);
  });

  it('counts a failure and leaves the event for the next round when the queue refuses', async () => {
    const { broker, outboxEvents, publisher } = setup();
    jest.spyOn(broker, 'send').mockRejectedValue(new Error('queue down'));
    expect(await publisher.publish()).toBe(0);
    expect(outboxEvents.recordFailure).toHaveBeenCalledWith(1, 77);
    expect(outboxEvents.markPublished).not.toHaveBeenCalled();
  });

  it('carries on with the next event after one fails', async () => {
    const { broker, outboxEvents, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([EVENT, { ...EVENT, id: 2 }]);
    jest.spyOn(broker, 'send').mockRejectedValueOnce(new Error('blip'));
    expect(await publisher.publish()).toBe(1);
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(2, 77);
  });

  it('does not run two rounds at once', async () => {
    const { outboxEvents, publisher } = setup();
    const first = publisher.publish();
    expect(await publisher.publish()).toBe(0);
    await first;
    expect(outboxEvents.getPending).toHaveBeenCalledTimes(1);
  });

  it('holds a hold check back until it is due', async () => {
    const { broker, outboxEvents, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([
      {
        ...EVENT,
        type: OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK,
        resourceType: RESOURCE_TYPE.ORDER,
        payload: { dueAt: new Date(Date.now() + 30_000).toISOString() },
      },
    ]);
    const send = jest.spyOn(broker, 'send');
    await publisher.publish();
    expect(send).toHaveBeenCalledWith(QUEUE.WORKFLOW, expect.any(String), {
      delaySeconds: expect.any(Number),
    });
    const delay = (send.mock.calls[0][2] as { delaySeconds: number }).delaySeconds;
    expect(delay).toBeGreaterThanOrEqual(29);
    expect(delay).toBeLessThanOrEqual(30);
  });

  it('knows a route for every event type', () => {
    expect(Object.keys(EVENT_ROUTES).sort()).toEqual(Object.values(OUTBOX_EVENT_TYPE).sort());
  });
});
