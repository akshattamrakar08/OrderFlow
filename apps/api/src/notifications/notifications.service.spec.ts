import {
  EVENT_LOG_STATUS,
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '@datastore';
import { SKIP_REASON } from './enums/notifications.enum';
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

function setup(
  options: {
    email?: string | null;
    notifyByEmail?: boolean;
    order?: boolean;
    sentBefore?: boolean;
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
      getById: jest.fn().mockResolvedValue({
        id: 5,
        email: options.email === undefined ? 'ada@example.com' : options.email,
        fullName: 'Ada Lovelace',
      }),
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
  const service = new NotificationsService({ dao } as never, config as never, channels);
  return { dao, channels, service };
}

const event = (type: OUTBOX_EVENT_TYPE, payload: object = {}) =>
  ({ id: 1, type, aggregateId: 10, payload: { orderId: '10', ...payload } }) as never;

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
});
