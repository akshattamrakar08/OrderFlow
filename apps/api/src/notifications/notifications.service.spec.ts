import {
  EVENT_LOG_STATUS,
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '@datastore';
import { NOTIFICATION_SUBJECT, SKIP_REASON } from './enums/notifications.enum';
import { AccountNotificationHandler } from './handlers/account-notification.handler';
import { OrderNotificationHandler } from './handlers/order-notification.handler';
import { NotificationHandlerFactory } from './notification-handler.factory';
import type { Notification, NotificationChannel } from './interfaces/notifications.interface';
import { NotificationsService } from './notifications.service';

function channel(result: object | Error = { status: EVENT_LOG_STATUS.SENT }) {
  const deliver = jest.fn((notification: Notification) => {
    void notification;
    return result instanceof Error ? Promise.reject(result) : Promise.resolve(result);
  });
  return { channel: NOTIFICATION_CHANNEL.EMAIL, deliver } as unknown as NotificationChannel & {
    deliver: typeof deliver;
  };
}

const TEMPLATE = { channel: NOTIFICATION_CHANNEL.EMAIL, code: 'order-placed' };
const WITHOUT_TEMPLATE = [
  OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
  OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
  OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
  OUTBOX_EVENT_TYPE.INVENTORY_RESERVED,
];

const USER_EVENTS = [
  OUTBOX_EVENT_TYPE.USER_REGISTERED,
  OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED,
  OUTBOX_EVENT_TYPE.USER_CONFIRMED,
];

function setup(
  options: {
    email?: string | null;
    notifyByEmail?: boolean;
    order?: boolean;
    sentBefore?: boolean;
    user?: boolean;
  } = {},
  channels = [channel()],
) {
  const dao = {
    orders: {
      getById: jest.fn().mockResolvedValue(
        options.order === false
          ? undefined
          : {
              id: 10,
              userIdentityId: 5,
              currencyId: 3,
              totalAmount: 134_900,
              createdAt: new Date('2027-01-01T08:00:00Z'),
            },
      ),
    },
    orderItems: {
      getByOrderId: jest.fn().mockResolvedValue([{ productId: 1, quantity: 2, unitPrice: 67_450 }]),
    },
    inventory: { getByIds: jest.fn().mockResolvedValue([{ id: 1, name: 'Ceramic mug' }]) },
    currencies: { getByIds: jest.fn().mockResolvedValue([{ id: 3, code: 'INR' }]) },
    userIdentities: {
      getById: jest.fn().mockResolvedValue(
        options.user === false
          ? undefined
          : {
              id: 5,
              email: options.email === undefined ? 'ada@example.com' : options.email,
              fullName: 'Ada Lovelace',
            },
      ),
    },
    userIdentityAssociations: {
      getByIdentityAndType: jest.fn().mockResolvedValue({ resourceId: 9 }),
    },
    customers: {
      getById: jest.fn().mockResolvedValue({ notifyByEmail: options.notifyByEmail ?? true }),
    },
    payments: {
      getByOrderId: jest.fn().mockResolvedValue({ expiresAt: new Date('2027-01-01T08:05:00Z') }),
    },
    notificationTemplates: {
      getForEvent: jest
        .fn()
        .mockImplementation((type: OUTBOX_EVENT_TYPE) =>
          Promise.resolve(WITHOUT_TEMPLATE.includes(type) ? [] : [TEMPLATE]),
        ),
    },
    outboxEventLogs: {
      getByEvent: jest
        .fn()
        .mockResolvedValue(
          options.sentBefore
            ? [{ channel: NOTIFICATION_CHANNEL.EMAIL, status: EVENT_LOG_STATUS.SENT }]
            : [],
        ),
    },
  };
  const config = { notifications: { webBaseUrl: 'http://localhost:4200' } };
  const database = { dao } as never;
  const factory = new NotificationHandlerFactory([
    new OrderNotificationHandler(database, config as never),
    new AccountNotificationHandler(database, config as never),
  ]);
  const service = new NotificationsService(database, channels, factory);
  return { dao, channels, service };
}

const event = (type: OUTBOX_EVENT_TYPE, payload: object = {}) =>
  ({ id: 1, type, resourceId: 10, payload: { orderId: '10', ...payload } }) as never;

describe('NotificationsService', () => {
  it('looks the template up by event, and hands it to the channel with the notification', async () => {
    const { dao, channels, service } = setup();
    const reports = await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED));
    expect(dao.notificationTemplates.getForEvent).toHaveBeenCalledWith(
      OUTBOX_EVENT_TYPE.ORDER_CREATED,
      undefined,
    );
    expect(reports).toMatchObject([
      { channel: NOTIFICATION_CHANNEL.EMAIL, status: EVENT_LOG_STATUS.SENT },
    ]);
    expect(channels[0].deliver).toHaveBeenCalledWith(expect.anything(), TEMPLATE);
  });

  it.each([
    [{ reason: ORDER_CANCEL_REASON.PAYMENT_FAILED }, ORDER_CANCEL_REASON.PAYMENT_FAILED],
    [{ reason: ORDER_CANCEL_REASON.PAYMENT_EXPIRED }, ORDER_CANCEL_REASON.PAYMENT_EXPIRED],
    [{}, ORDER_CANCEL_REASON.PAYMENT_FAILED],
  ])('finds the cancelled order template by its reason (%j)', async (payload, reason) => {
    const { dao, service } = setup();
    await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CANCELLED, payload));
    expect(dao.notificationTemplates.getForEvent).toHaveBeenCalledWith(
      OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
      reason,
    );
  });

  it('gives the channel what happened, with no wording or layout', async () => {
    const { channels, service } = setup();
    await service.handle(event(OUTBOX_EVENT_TYPE.PAYMENT_INITIATED));
    expect(channels[0].deliver.mock.calls[0][0]).toEqual({
      subject: NOTIFICATION_SUBJECT.ORDER,
      recipient: {
        userIdentityId: 5,
        name: 'Ada',
        email: 'ada@example.com',
        allows: { [NOTIFICATION_CHANNEL.EMAIL]: true },
      },
      order: {
        id: 10,
        createdAt: new Date('2027-01-01T08:00:00Z'),
        currency: 'INR',
        total: 134_900,
        items: [{ name: 'Ceramic mug', quantity: 2, total: 134_900 }],
        payBy: new Date('2027-01-01T08:05:00Z'),
      },
      links: {
        pay: 'http://localhost:4200/orders/10/pay',
        order: 'http://localhost:4200/orders/10',
        newOrder: 'http://localhost:4200/orders/new',
      },
    });
  });

  it.each(WITHOUT_TEMPLATE)(
    'sends nothing for %s, which has no template, but says so',
    async (type) => {
      const { channels, service } = setup();
      expect(await service.handle(event(type))).toMatchObject([
        { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_TEMPLATE },
      ]);
      expect(channels[0].deliver).not.toHaveBeenCalled();
    },
  );

  it('says so when the order is gone', async () => {
    const { channels, service } = setup({ order: false });
    expect(await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED))).toMatchObject([
      { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_ORDER },
    ]);
    expect(channels[0].deliver).not.toHaveBeenCalled();
  });

  it('tells the channel what the customer allows, and leaves the decision to it', async () => {
    const { channels, service } = setup({ notifyByEmail: false, email: null });
    await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED));
    const { recipient } = channels[0].deliver.mock.calls[0][0];
    expect(recipient.allows[NOTIFICATION_CHANNEL.EMAIL]).toBe(false);
    expect(recipient.email).toBeUndefined();
  });

  it('reports a channel that fails, without losing the others', async () => {
    const failing = channel(new Error('smtp down for ada@example.com'));
    const working = { ...channel(), channel: 'WEBSOCKET' as NOTIFICATION_CHANNEL };
    const { dao, service } = setup({}, [failing, working]);
    dao.notificationTemplates.getForEvent.mockResolvedValue([
      TEMPLATE,
      { ...TEMPLATE, channel: 'WEBSOCKET' },
    ]);
    const reports = await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED));
    expect(reports).toMatchObject([
      {
        channel: NOTIFICATION_CHANNEL.EMAIL,
        status: EVENT_LOG_STATUS.FAILED,
        detail: 'smtp down for ***',
      },
      { channel: 'WEBSOCKET', status: EVENT_LOG_STATUS.SENT },
    ]);
  });

  it('does not send again on a channel that already sent this event', async () => {
    const { channels, service } = setup({ sentBefore: true });
    expect(await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED))).toMatchObject([
      {
        channel: NOTIFICATION_CHANNEL.EMAIL,
        status: EVENT_LOG_STATUS.SKIPPED,
        detail: SKIP_REASON.ALREADY_SENT,
      },
    ]);
    expect(channels[0].deliver).not.toHaveBeenCalled();
  });

  it('does not ask a channel that has no template for the event', async () => {
    const other = { ...channel(), channel: 'WEBSOCKET' as NOTIFICATION_CHANNEL };
    const { service } = setup({}, [channel(), other]);
    const reports = await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED));
    expect(reports).toMatchObject([
      { channel: NOTIFICATION_CHANNEL.EMAIL, status: EVENT_LOG_STATUS.SENT },
      { channel: 'WEBSOCKET', status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_TEMPLATE },
    ]);
    expect(other.deliver).not.toHaveBeenCalled();
  });

  it('reports a failure while preparing the notification', async () => {
    const { dao, service } = setup();
    dao.inventory.getByIds.mockRejectedValue(new Error('db down'));
    expect(await service.handle(event(OUTBOX_EVENT_TYPE.ORDER_CREATED))).toMatchObject([
      { status: EVENT_LOG_STATUS.FAILED, detail: 'db down' },
    ]);
  });

  it('builds a notification for the account events from the user, with a code and no order', async () => {
    const { dao, channels, service } = setup();
    await service.handle(
      event(OUTBOX_EVENT_TYPE.USER_REGISTERED, {
        orderId: undefined,
        code: '123456',
        codeMinutes: 10,
      }),
    );
    expect(dao.userIdentities.getById).toHaveBeenCalledWith(10);
    expect(dao.orders.getById).not.toHaveBeenCalled();
    expect(channels[0].deliver.mock.calls[0][0]).toEqual({
      subject: NOTIFICATION_SUBJECT.ACCOUNT,
      recipient: {
        userIdentityId: 5,
        name: 'Ada',
        email: 'ada@example.com',
        allows: { [NOTIFICATION_CHANNEL.EMAIL]: true },
      },
      code: '123456',
      codeMinutes: 10,
      links: { home: 'http://localhost:4200/' },
    });
  });

  it('sends account emails even to someone who turned customer emails off', async () => {
    const { channels, service } = setup({ notifyByEmail: false });
    await service.handle(event(OUTBOX_EVENT_TYPE.USER_CONFIRMED));
    expect(channels[0].deliver.mock.calls[0][0].recipient.allows).toEqual({
      [NOTIFICATION_CHANNEL.EMAIL]: true,
    });
  });

  it.each([OUTBOX_EVENT_TYPE.USER_REGISTERED, OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED])(
    'skips %s when the code is no longer in the event',
    async (type) => {
      const { channels, service } = setup();
      expect(await service.handle(event(type))).toMatchObject([
        { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_CODE },
      ]);
      expect(channels[0].deliver).not.toHaveBeenCalled();
    },
  );

  it('says so when the user is gone', async () => {
    const { service } = setup({ user: false });
    expect(await service.handle(event(OUTBOX_EVENT_TYPE.USER_CONFIRMED))).toMatchObject([
      { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_RECIPIENT },
    ]);
  });

  it('asks for the code to be removed from the account events once handled, and nothing else', () => {
    const { service } = setup();
    for (const type of USER_EVENTS) {
      expect(service.redactionsOf(event(type))).toEqual(['code']);
    }
    expect(service.redactionsOf(event(OUTBOX_EVENT_TYPE.ORDER_CREATED))).toEqual([]);
  });

  it('skips an event that no handler knows', async () => {
    const { service } = setup();
    expect(await service.handle(event('SOMETHING_NEW' as OUTBOX_EVENT_TYPE))).toMatchObject([
      { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_HANDLER },
    ]);
  });
});
