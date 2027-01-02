import type { NotificationTemplateRow } from '@datastore';
import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '@datastore';
import { NOTIFICATION_SUBJECT, SKIP_REASON } from '../../enums/notifications.enum';
import type { Notification } from '../../interfaces/notifications.interface';
import { EmailChannel } from './email.channel';

const TEMPLATE = { code: 'order-placed' } as NotificationTemplateRow;

function notification(overrides: Partial<Notification['recipient']> = {}): Notification {
  return {
    subject: NOTIFICATION_SUBJECT.ORDER,
    recipient: {
      userIdentityId: 5,
      name: 'Ada',
      email: 'ada@example.com',
      allows: { [NOTIFICATION_CHANNEL.EMAIL]: true },
      ...overrides,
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
  };
}

describe('EmailChannel', () => {
  const transport = { send: jest.fn().mockResolvedValue(undefined) };
  const renderer = {
    render: jest.fn().mockResolvedValue({ subject: 'Hello', html: '<p>Hi</p>', text: 'Hi' }),
  };
  const email = new EmailChannel(renderer as never, transport, 'OrderFlow');

  beforeEach(() => {
    transport.send.mockClear();
    renderer.render.mockClear();
  });

  it('renders the template with the order written for a person, and sends it', async () => {
    expect(await email.deliver(notification(), TEMPLATE)).toEqual({
      status: EVENT_LOG_STATUS.SENT,
    });
    expect(renderer.render).toHaveBeenCalledWith(TEMPLATE, {
      brand: 'OrderFlow',
      name: 'Ada',
      orderId: '10',
      placedOn: '1 Jan 2027',
      items: [{ name: 'Ceramic mug', quantity: 2, total: '₹1,349.00' }],
      total: '₹1,349.00',
      expiresAt: '1 Jan 2027, 1:35 pm',
      payUrl: 'http://localhost:4200/orders/10/pay',
      orderUrl: 'http://localhost:4200/orders/10',
      newOrderUrl: 'http://localhost:4200/orders/new',
    });
    expect(transport.send).toHaveBeenCalledWith({
      to: 'ada@example.com',
      subject: 'Hello',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
  });

  it('skips a customer who turned email off', async () => {
    expect(
      await email.deliver(
        notification({ allows: { [NOTIFICATION_CHANNEL.EMAIL]: false } }),
        TEMPLATE,
      ),
    ).toEqual({ status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.OPTED_OUT });
    expect(transport.send).not.toHaveBeenCalled();
  });

  it('skips someone with no address', async () => {
    expect(await email.deliver(notification({ email: undefined }), TEMPLATE)).toEqual({
      status: EVENT_LOG_STATUS.SKIPPED,
      detail: SKIP_REASON.NO_ADDRESS,
    });
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('lets a failed send fail, so the event is tried again', async () => {
    transport.send.mockRejectedValueOnce(new Error('smtp down'));
    await expect(email.deliver(notification(), TEMPLATE)).rejects.toThrow('smtp down');
  });

  it('renders an account email with the code and the link to the shop', async () => {
    const account: Notification = {
      subject: NOTIFICATION_SUBJECT.ACCOUNT,
      recipient: notification().recipient,
      code: '123456',
      codeMinutes: 10,
      links: { home: 'http://localhost:4200/' },
    };
    await email.deliver(account, TEMPLATE);
    expect(renderer.render).toHaveBeenCalledWith(TEMPLATE, {
      brand: 'OrderFlow',
      name: 'Ada',
      code: '123456',
      codeMinutes: 10,
      shopUrl: 'http://localhost:4200/',
    });
    expect(transport.send).toHaveBeenCalledWith(expect.objectContaining({ to: 'ada@example.com' }));
  });
});
