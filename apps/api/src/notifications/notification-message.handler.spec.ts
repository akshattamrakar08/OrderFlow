import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '@datastore';
import { NotificationMessageHandler } from './notification-message.handler';

const CONTEXT = { transaction: { tx: true }, actorId: 77, attempt: 2 } as never;
const SENT = { channel: NOTIFICATION_CHANNEL.EMAIL, status: EVENT_LOG_STATUS.SENT, durationMs: 12 };

function setup(withEmail = true) {
  const dao = {
    outboxEventLogs: { add: jest.fn().mockResolvedValue(undefined) },
    outboxEvents: { redactPayload: jest.fn().mockResolvedValue(undefined) },
  };
  const notifications = {
    handle: jest.fn().mockResolvedValue([SENT]),
    redactionsOf: jest.fn().mockReturnValue(['code']),
  };
  const consumers = { register: jest.fn() };
  const handler = new NotificationMessageHandler(
    { dao } as never,
    { notifications: { email: withEmail ? { user: 'a' } : undefined } } as never,
    notifications as never,
    consumers as never,
  );
  return { dao, notifications, consumers, handler };
}

describe('NotificationMessageHandler', () => {
  it('registers itself only when an email account is set', () => {
    const on = setup();
    on.handler.onModuleInit();
    expect(on.consumers.register).toHaveBeenCalledWith(on.handler);
    const off = setup(false);
    off.handler.onModuleInit();
    expect(off.consumers.register).not.toHaveBeenCalled();
  });

  it('logs the try with the delivery number, then removes the used payload keys', async () => {
    const { dao, handler } = setup();
    await handler.handle({ id: 5 } as never, CONTEXT);
    expect(dao.outboxEventLogs.add).toHaveBeenCalledWith(
      expect.objectContaining({
        outboxEventId: 5,
        attempt: 2,
        status: EVENT_LOG_STATUS.SENT,
        createdBy: 77,
      }),
    );
    expect(dao.outboxEvents.redactPayload).toHaveBeenCalledWith(5, ['code'], 77, { tx: true });
  });

  it('logs a failure and throws so the queue delivers the message again', async () => {
    const { dao, notifications, handler } = setup();
    notifications.handle.mockResolvedValue([
      {
        channel: NOTIFICATION_CHANNEL.EMAIL,
        status: EVENT_LOG_STATUS.FAILED,
        detail: 'smtp down',
        durationMs: 3,
      },
    ]);
    await expect(handler.handle({ id: 5 } as never, CONTEXT)).rejects.toThrow(/failed/);
    expect(dao.outboxEventLogs.add).toHaveBeenCalledWith(
      expect.objectContaining({ status: EVENT_LOG_STATUS.FAILED, detail: 'smtp down' }),
    );
    expect(dao.outboxEvents.redactPayload).not.toHaveBeenCalled();
  });

  it('treats a throw from the service as a failure', async () => {
    const { notifications, handler } = setup();
    notifications.handle.mockRejectedValue(new Error('boom'));
    await expect(handler.handle({ id: 5 } as never, CONTEXT)).rejects.toThrow();
  });

  it('does not fail the message because a log could not be written', async () => {
    const { dao, handler } = setup();
    dao.outboxEventLogs.add.mockRejectedValue(new Error('db'));
    await expect(handler.handle({ id: 5 } as never, CONTEXT)).resolves.toBeUndefined();
  });
});
