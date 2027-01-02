// Checks the email templates seeded in the real local MySQL. Run with `yarn test:integration`.
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { DatabaseConnection, NotificationTemplateRow } from '@datastore';
import { NOTIFICATION_CHANNEL, ORDER_CANCEL_REASON, OUTBOX_EVENT_TYPE } from '@datastore';
import { AppModule } from '../src/app.module';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';
import type {
  AccountEmailContext,
  EmailContext,
  OrderEmailContext,
} from '../src/notifications/channels/email/email.interface';
import { EmailRenderer } from '../src/notifications/channels/email/email-renderer.service';

const ACCOUNT: AccountEmailContext = {
  brand: 'OrderFlow',
  name: 'Ada',
  code: '482913',
  codeMinutes: 10,
  shopUrl: 'http://localhost:4200/',
};

const CONTEXT: OrderEmailContext = {
  brand: 'OrderFlow',
  name: 'Ada',
  orderId: '10',
  placedOn: '1 Jan 2027',
  items: [
    { name: 'Ceramic mug', quantity: 2, total: '₹900.00' },
    { name: 'Canvas tote', quantity: 1, total: '₹899.00' },
  ],
  total: '₹1,799.00',
  expiresAt: '1 Jan 2027, 10:05 am',
  payUrl: 'http://localhost:4200/orders/10/pay',
  orderUrl: 'http://localhost:4200/orders/10',
  newOrderUrl: 'http://localhost:4200/orders/new',
};

const NOTIFYING: Array<[OUTBOX_EVENT_TYPE, ORDER_CANCEL_REASON | undefined, string]> = [
  [OUTBOX_EVENT_TYPE.ORDER_CREATED, undefined, 'We received your order 10'],
  [OUTBOX_EVENT_TYPE.PAYMENT_INITIATED, undefined, 'Complete your payment for order 10'],
  [OUTBOX_EVENT_TYPE.ORDER_CONFIRMED, undefined, 'Payment received, order 10 is confirmed'],
  [
    OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    ORDER_CANCEL_REASON.PAYMENT_FAILED,
    'Order 10 was cancelled: the payment did not go through',
  ],
  [
    OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    ORDER_CANCEL_REASON.PAYMENT_EXPIRED,
    'Order 10 was cancelled: the time to pay ran out',
  ],
  [OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED, undefined, 'Your refund for order 10'],
];

describe('notification templates (integration: real MySQL)', () => {
  let app: INestApplication;
  let database: DatabaseConnection;
  let renderer: EmailRenderer;

  beforeAll(async () => {
    process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    renderer = app.get(EmailRenderer);
  });

  afterAll(async () => {
    await app.close();
  });

  async function templateFor(
    type: OUTBOX_EVENT_TYPE,
    reason?: ORDER_CANCEL_REASON,
  ): Promise<NotificationTemplateRow> {
    const found = await database.dao.notificationTemplates.getForEvent(type, reason);
    expect(found).toHaveLength(1);
    expect(found[0].channel).toBe(NOTIFICATION_CHANNEL.EMAIL);
    return found[0];
  }

  it.each(NOTIFYING)('has one email template for %s %s', async (type, reason, subject) => {
    const email = await renderer.render(await templateFor(type, reason), CONTEXT);
    expect(email.subject).toBe(subject);
    expect(email.html).toContain('Hi Ada,');
    expect(email.html).toContain('2 &times; Ceramic mug');
    expect(email.html).toContain('₹1,799.00');
    expect(email.text).toContain('₹1,799.00');
  });

  it.each(NOTIFYING)(
    '%s %s is a table layout with inline styles and no modern CSS',
    async (type, reason) => {
      const { html } = await renderer.render(await templateFor(type, reason), CONTEXT);
      expect(html).toContain('<table');
      expect(html).toContain('style="');
      expect(html).not.toMatch(/<style|<link|var\(|display:\s*(flex|grid)|@media|<script|<img/i);
    },
  );

  it('has no template for events that tell the customer nothing', async () => {
    for (const type of [
      OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
      OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
      OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
      OUTBOX_EVENT_TYPE.INVENTORY_RESERVED,
      OUTBOX_EVENT_TYPE.INVENTORY_RESERVATION_FAILED,
    ]) {
      expect(await database.dao.notificationTemplates.getForEvent(type)).toEqual([]);
    }
  });

  it('keeps a template for each reason an order is cancelled', async () => {
    const failed = await templateFor(
      OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
      ORDER_CANCEL_REASON.PAYMENT_FAILED,
    );
    const expired = await templateFor(
      OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
      ORDER_CANCEL_REASON.PAYMENT_EXPIRED,
    );
    expect(failed.id).not.toBe(expired.id);
  });

  it('puts the right link on the call to action', async () => {
    const pay = await renderer.render(await templateFor(OUTBOX_EVENT_TYPE.ORDER_CREATED), CONTEXT);
    const confirmed = await renderer.render(
      await templateFor(OUTBOX_EVENT_TYPE.ORDER_CONFIRMED),
      CONTEXT,
    );
    const again = await renderer.render(
      await templateFor(OUTBOX_EVENT_TYPE.ORDER_CANCELLED, ORDER_CANCEL_REASON.PAYMENT_EXPIRED),
      CONTEXT,
    );
    expect(pay.html).toContain('href="http://localhost:4200/orders/10/pay"');
    expect(confirmed.html).toContain('href="http://localhost:4200/orders/10"');
    expect(again.html).toContain('href="http://localhost:4200/orders/new"');
  });

  it('tells the customer until when the held items stay theirs', async () => {
    const { text } = await renderer.render(
      await templateFor(OUTBOX_EVENT_TYPE.PAYMENT_INITIATED),
      CONTEXT,
    );
    expect(text).toContain('1 Jan 2027, 10:05 am');
  });

  it('escapes anything a customer typed, so it cannot inject markup', async () => {
    const { html } = await renderer.render(await templateFor(OUTBOX_EVENT_TYPE.ORDER_CREATED), {
      ...CONTEXT,
      name: '<script>alert(1)</script>',
      items: [{ name: '<b onclick="x">Mug</b>', quantity: 1, total: '₹1.00' }],
    });
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b onclick');
    expect(html).toContain('&lt;script&gt;');
  });

  const ACCOUNT_EVENTS: Array<[OUTBOX_EVENT_TYPE, string]> = [
    [OUTBOX_EVENT_TYPE.USER_REGISTERED, 'Your OrderFlow confirmation code: 482913'],
    [OUTBOX_EVENT_TYPE.USER_VERIFICATION_REQUESTED, 'Your OrderFlow confirmation code: 482913'],
    [OUTBOX_EVENT_TYPE.USER_CONFIRMED, 'Welcome to OrderFlow'],
  ];

  it.each(ACCOUNT_EVENTS)('has an account email for %s', async (type, subject) => {
    const email = await renderer.render(await templateFor(type), ACCOUNT as EmailContext);
    expect(email.subject).toBe(subject);
    expect(email.html).toContain('Hi Ada,');
    expect(email.html).toContain('<table');
    expect(email.html).not.toMatch(
      /<style|<link|var\(|display:\s*(flex|grid)|@media|<script|<img/i,
    );
    expect(email.html).not.toContain('placed an order');
  });

  it('shows the code large and says how long it works', async () => {
    const { html, text } = await renderer.render(
      await templateFor(OUTBOX_EVENT_TYPE.USER_REGISTERED),
      ACCOUNT as EmailContext,
    );
    expect(html).toContain('482913');
    expect(text).toContain('10 minutes');
  });

  it('links the welcome to the shop', async () => {
    const { html } = await renderer.render(
      await templateFor(OUTBOX_EVENT_TYPE.USER_CONFIRMED),
      ACCOUNT as EmailContext,
    );
    expect(html).toContain('href="http://localhost:4200/"');
  });
});
