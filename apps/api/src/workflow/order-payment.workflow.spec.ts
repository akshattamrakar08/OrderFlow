import { ORDER_CANCEL_REASON, ORDER_STATUS, OUTBOX_EVENT_TYPE } from '@datastore';
import { ORDER_PAYMENT_STATE } from './enums/workflow.enum';
import { OrderPaymentWorkflow } from './order-payment.workflow';

const CONTEXT = { transaction: { tx: true }, actorId: 77, attempt: 1 } as never;
const { RESERVED, CONFIRMING, CONFIRMED, CANCELLED, REFUND_PENDING, READY } = ORDER_PAYMENT_STATE;

function setup(state: ORDER_PAYMENT_STATE | undefined) {
  const workflows = {
    getByResource: jest.fn().mockResolvedValue(state && { id: 1, state, resourceId: 5 }),
    update: jest.fn().mockResolvedValue(true),
  };
  const orders = { transition: jest.fn().mockResolvedValue(true) };
  const outboxEvents = { add: jest.fn().mockResolvedValue(undefined) };
  const workflow = new OrderPaymentWorkflow({
    dao: { workflows, orders, outboxEvents },
  } as never);
  const run = (type: OUTBOX_EVENT_TYPE) =>
    workflow.handle({ type, resourceId: 5 } as never, CONTEXT);
  const rows = () => outboxEvents.add.mock.calls.map(([row]) => row);
  const emitted = () => rows().map((row) => row.type);
  return { workflows, orders, run, emitted, rows };
}

describe('OrderPaymentWorkflow', () => {
  it('claims the events that move it', () => {
    expect(new OrderPaymentWorkflow({} as never).events.sort()).toEqual(
      [
        OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
        OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
        OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
        OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED,
        OUTBOX_EVENT_TYPE.INVENTORY_RELEASED,
      ].sort(),
    );
  });

  it('asks for the stock to be committed when paid while it is held', async () => {
    const { workflows, run, emitted } = setup(RESERVED);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ from: [RESERVED], to: CONFIRMING }),
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED]);
  });

  it('does nothing twice when the payment event is repeated', async () => {
    const { workflows, run, emitted } = setup(RESERVED);
    workflows.update.mockResolvedValue(false);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(emitted()).toEqual([]);
  });

  it('confirms the order once the stock is committed', async () => {
    const { orders, run, emitted } = setup(CONFIRMING);
    await run(OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED);
    expect(orders.transition).toHaveBeenCalledWith(
      5,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CONFIRMED,
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.ORDER_CONFIRMED]);
  });

  it('ignores a commit result when it is not waiting for one', async () => {
    const { workflows, orders, run, emitted } = setup(CONFIRMED);
    workflows.update.mockResolvedValue(false);
    await run(OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED);
    expect(orders.transition).not.toHaveBeenCalled();
    expect(emitted()).toEqual([]);
  });

  it.each([
    [OUTBOX_EVENT_TYPE.PAYMENT_FAILED, ORDER_CANCEL_REASON.PAYMENT_FAILED],
    [OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED, ORDER_CANCEL_REASON.PAYMENT_EXPIRED],
  ])('on %s it cancels the order and releases the held stock', async (type, reason) => {
    const { orders, run, emitted, rows } = setup(RESERVED);
    await run(type);
    expect(orders.transition).toHaveBeenCalledWith(
      5,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CANCELLED,
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([
      OUTBOX_EVENT_TYPE.INVENTORY_RELEASE_REQUESTED,
      OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    ]);
    expect(rows()[1].payload).toEqual({ orderId: '5', reason });
  });

  it('cancels without a release when nothing was held', async () => {
    const { run, emitted } = setup(READY);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_FAILED);
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.ORDER_CANCELLED]);
  });

  it('leaves an ended workflow alone when a failure arrives late', async () => {
    const { workflows, run } = setup(CONFIRMED);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_FAILED);
    expect(workflows.update).not.toHaveBeenCalled();
  });

  it('marks the payment for refund when it succeeds after the order was cancelled', async () => {
    const { workflows, run, emitted } = setup(CANCELLED);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ from: [CANCELLED], to: REFUND_PENDING }),
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([]);
  });

  it('ignores an order that has no workflow', async () => {
    const { workflows, run } = setup(undefined);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(workflows.update).not.toHaveBeenCalled();
  });
});
