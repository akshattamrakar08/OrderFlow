import { CONSUMER, OUTBOX_EVENT_TYPE, PAYMENT_STATUS } from '@datastore';
import { PaymentMessageHandler } from './payment-message.handler';

const TX = { tx: true };
const after: Array<() => void> = [];
const CONTEXT = {
  transaction: TX,
  actorId: 77,
  attempt: 1,
  afterCommit: (task: () => void) => after.push(task),
} as never;

function setup(
  payment: object | null = {
    id: 40,
    orderId: 5,
    amount: 900,
    providerRef: 'pi_1',
    status: PAYMENT_STATUS.SUCCEEDED,
  },
) {
  const payments = {
    getByOrderId: jest.fn().mockResolvedValue(payment ?? undefined),
    transition: jest.fn().mockResolvedValue(true),
  };
  const outboxEvents = { add: jest.fn().mockResolvedValue(undefined) };
  const adapter = {
    cancel: jest.fn().mockResolvedValue(undefined),
    refund: jest.fn().mockResolvedValue(undefined),
  };
  const consumers = { register: jest.fn() };
  const feed = { publish: jest.fn() };
  const handler = new PaymentMessageHandler(
    { dao: { payments, outboxEvents } } as never,
    adapter as never,
    consumers as never,
    feed as never,
  );
  const run = (type: OUTBOX_EVENT_TYPE) =>
    handler.handle({ type, resourceId: 5 } as never, CONTEXT);
  return { payments, outboxEvents, adapter, consumers, feed, handler, run };
}

describe('PaymentMessageHandler', () => {
  it('registers itself as the payment worker', () => {
    const { handler, consumers } = setup();
    handler.onModuleInit();
    expect(consumers.register).toHaveBeenCalledWith(handler);
    expect(handler.consumer).toBe(CONSUMER.PAYMENT_WORKER);
  });

  it('cancels the payment at the provider', async () => {
    const { adapter, run } = setup();
    await run(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED);
    expect(adapter.cancel).toHaveBeenCalledWith('pi_1');
  });

  it('tells the waiting browser about the cancellation only after the commit', async () => {
    const { feed, run } = setup();
    after.length = 0;
    await run(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED);
    expect(feed.publish).not.toHaveBeenCalled();
    after.forEach((task) => task());
    expect(feed.publish).toHaveBeenCalledWith(5);
  });

  it('records the payment as cancelled once the provider has dropped it, with no webhook needed', async () => {
    const { payments, run } = setup();
    await run(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED);
    expect(payments.transition).toHaveBeenCalledWith(
      40,
      [PAYMENT_STATUS.PENDING],
      PAYMENT_STATUS.EXPIRED,
      77,
      TX,
    );
  });

  it('carries on when the provider cannot cancel, because it may just have been paid', async () => {
    const { adapter, payments, run } = setup();
    adapter.cancel.mockRejectedValue(new Error('already paid'));
    await expect(run(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED)).resolves.toBeUndefined();
    expect(payments.transition).not.toHaveBeenCalled();
  });

  it('refunds with the same key every time, records it and says so', async () => {
    const { payments, adapter, outboxEvents, run } = setup();
    await run(OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED);
    expect(payments.transition).toHaveBeenNthCalledWith(
      1,
      40,
      [PAYMENT_STATUS.SUCCEEDED],
      PAYMENT_STATUS.REFUND_PENDING,
      77,
      TX,
    );
    expect(adapter.refund).toHaveBeenCalledWith('pi_1', 'refund-payment-40');
    expect(payments.transition).toHaveBeenNthCalledWith(
      2,
      40,
      [PAYMENT_STATUS.REFUND_PENDING],
      PAYMENT_STATUS.REFUNDED,
      77,
      TX,
    );
    expect(outboxEvents.add).toHaveBeenCalledWith(
      expect.objectContaining({ type: OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED, resourceId: 5 }),
      TX,
    );
  });

  it('throws when the provider refuses the refund, so the queue delivers it again', async () => {
    const { adapter, outboxEvents, run } = setup();
    adapter.refund.mockRejectedValue(new Error('provider down'));
    await expect(run(OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED)).rejects.toThrow('provider down');
    expect(outboxEvents.add).not.toHaveBeenCalled();
  });

  it('does not refund twice', async () => {
    const { adapter, run } = setup({
      id: 40,
      orderId: 5,
      providerRef: 'pi_1',
      status: PAYMENT_STATUS.REFUNDED,
    });
    await run(OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED);
    expect(adapter.refund).not.toHaveBeenCalled();
  });

  it('ignores an order with no payment, or other events', async () => {
    const none = setup(null);
    await none.run(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED);
    expect(none.adapter.cancel).not.toHaveBeenCalled();
    const other = setup();
    await other.run(OUTBOX_EVENT_TYPE.ORDER_CREATED);
    expect(other.payments.getByOrderId).not.toHaveBeenCalled();
  });
});
