import { OUTBOX_EVENT_TYPE } from '@datastore';
import type { NotificationHandler } from './interfaces/notifications.interface';
import { NotificationHandlerFactory } from './notification-handler.factory';

const handler = (...events: OUTBOX_EVENT_TYPE[]): NotificationHandler => ({
  events,
  redact: [],
  build: jest.fn(),
});

describe('NotificationHandlerFactory', () => {
  it('finds the handler that knows the event', () => {
    const orders = handler(OUTBOX_EVENT_TYPE.ORDER_CREATED, OUTBOX_EVENT_TYPE.ORDER_CONFIRMED);
    const accounts = handler(OUTBOX_EVENT_TYPE.USER_REGISTERED);
    const factory = new NotificationHandlerFactory([orders, accounts]);
    expect(factory.for(OUTBOX_EVENT_TYPE.ORDER_CONFIRMED)).toBe(orders);
    expect(factory.for(OUTBOX_EVENT_TYPE.USER_REGISTERED)).toBe(accounts);
  });

  it('knows nothing of an event no handler claims', () => {
    const factory = new NotificationHandlerFactory([handler(OUTBOX_EVENT_TYPE.ORDER_CREATED)]);
    expect(factory.for(OUTBOX_EVENT_TYPE.USER_CONFIRMED)).toBeUndefined();
  });

  it('refuses to start when two handlers claim one event', () => {
    expect(
      () =>
        new NotificationHandlerFactory([
          handler(OUTBOX_EVENT_TYPE.ORDER_CREATED),
          handler(OUTBOX_EVENT_TYPE.ORDER_CREATED),
        ]),
    ).toThrow('ORDER_CREATED');
  });
});
