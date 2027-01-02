import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '@datastore';
import { OutboxPublisher } from './outbox-publisher.service';

const SENT = { channel: NOTIFICATION_CHANNEL.EMAIL, status: EVENT_LOG_STATUS.SENT, durationMs: 12 };

function setup(email: object | undefined = { user: 'a', password: 'b', fromName: 'c' }) {
  const outboxEvents = {
    getPending: jest.fn().mockResolvedValue([]),
    markPublished: jest.fn().mockResolvedValue(true),
    recordFailure: jest.fn().mockResolvedValue(undefined),
  };
  const outboxEventLogs = { add: jest.fn().mockResolvedValue(undefined) };
  const notifications = {
    handle: jest.fn().mockResolvedValue([SENT]),
    redactionsOf: jest.fn().mockReturnValue([]),
  };
  const actors = { getActorId: jest.fn().mockResolvedValue(77) };
  const config = { notifications: { pollIntervalSeconds: 5, email } };
  const publisher = new OutboxPublisher(
    { dao: { outboxEvents, outboxEventLogs } } as never,
    config as never,
    notifications as never,
    actors as never,
  );
  return { outboxEvents, outboxEventLogs, notifications, publisher };
}

describe('OutboxPublisher', () => {
  it('handles each pending event in order, logs it and marks it done', async () => {
    const { outboxEvents, outboxEventLogs, notifications, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([
      { id: 1, attempts: 0 },
      { id: 2, attempts: 0 },
    ]);
    expect(await publisher.publish()).toBe(2);
    expect(notifications.handle.mock.calls.map(([event]) => event.id)).toEqual([1, 2]);
    expect(outboxEvents.markPublished.mock.calls).toEqual([
      [1, 77, []],
      [2, 77, []],
    ]);
    expect(outboxEventLogs.add).toHaveBeenCalledWith({
      outboxEventId: 1,
      channel: NOTIFICATION_CHANNEL.EMAIL,
      status: EVENT_LOG_STATUS.SENT,
      attempt: 1,
      detail: undefined,
      durationMs: 12,
      createdBy: 77,
      updatedBy: 77,
    });
  });

  it('numbers the attempt from the failures so far', async () => {
    const { outboxEvents, outboxEventLogs, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([{ id: 1, attempts: 2 }]);
    await publisher.publish();
    expect(outboxEventLogs.add).toHaveBeenCalledWith(expect.objectContaining({ attempt: 3 }));
  });

  it('keeps an event for the next round when a channel failed, and still does the others', async () => {
    const { outboxEvents, outboxEventLogs, notifications, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([
      { id: 1, attempts: 0 },
      { id: 2, attempts: 0 },
    ]);
    notifications.handle.mockResolvedValueOnce([
      {
        channel: NOTIFICATION_CHANNEL.EMAIL,
        status: EVENT_LOG_STATUS.FAILED,
        detail: 'smtp down',
        durationMs: 3,
      },
    ]);
    expect(await publisher.publish()).toBe(1);
    expect(outboxEvents.recordFailure).toHaveBeenCalledWith(1, 77);
    expect(outboxEvents.markPublished).toHaveBeenCalledTimes(1);
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(2, 77, []);
    expect(outboxEventLogs.add).toHaveBeenCalledWith(
      expect.objectContaining({
        outboxEventId: 1,
        status: EVENT_LOG_STATUS.FAILED,
        detail: 'smtp down',
      }),
    );
  });

  it('logs an event that sent nothing, so every event has a trace', async () => {
    const { outboxEvents, outboxEventLogs, notifications, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([{ id: 1, attempts: 0 }]);
    notifications.handle.mockResolvedValue([
      { status: EVENT_LOG_STATUS.SKIPPED, detail: 'NO_NOTIFICATION', durationMs: 0 },
    ]);
    await publisher.publish();
    expect(outboxEventLogs.add).toHaveBeenCalledWith(
      expect.objectContaining({ channel: undefined, status: EVENT_LOG_STATUS.SKIPPED }),
    );
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(1, 77, []);
  });

  it('records a failure when handling itself throws', async () => {
    const { outboxEvents, notifications, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([{ id: 1, attempts: 0 }]);
    notifications.handle.mockRejectedValue(new Error('boom'));
    expect(await publisher.publish()).toBe(0);
    expect(outboxEvents.recordFailure).toHaveBeenCalledWith(1, 77);
  });

  it('does not repeat work because the log could not be written', async () => {
    const { outboxEvents, outboxEventLogs, publisher } = setup();
    outboxEvents.getPending.mockResolvedValue([{ id: 1, attempts: 0 }]);
    outboxEventLogs.add.mockRejectedValue(new Error('db hiccup'));
    expect(await publisher.publish()).toBe(1);
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(1, 77, []);
  });

  it('does not overlap itself', async () => {
    const { outboxEvents, publisher } = setup();
    let release: () => void = () => undefined;
    outboxEvents.getPending.mockReturnValue(
      new Promise((resolve) => (release = () => resolve([]))),
    );
    const first = publisher.publish();
    expect(await publisher.publish()).toBe(0);
    release();
    await first;
    expect(outboxEvents.getPending).toHaveBeenCalledTimes(1);
  });

  it('survives the outbox being unreadable', async () => {
    const { outboxEvents, publisher } = setup();
    outboxEvents.getPending.mockRejectedValue(new Error('db down'));
    await expect(publisher.publish()).resolves.toBe(0);
  });

  it('does not start polling without an email account', () => {
    const { publisher } = setup(undefined);
    publisher.onApplicationBootstrap();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('has the code removed from the event when it is published', async () => {
    const { outboxEvents, notifications, publisher } = setup();
    notifications.redactionsOf.mockReturnValue(['code']);
    outboxEvents.getPending.mockResolvedValue([{ id: 1, attempts: 0 }]);
    await publisher.publish();
    expect(outboxEvents.markPublished).toHaveBeenCalledWith(1, 77, ['code']);
  });
});
