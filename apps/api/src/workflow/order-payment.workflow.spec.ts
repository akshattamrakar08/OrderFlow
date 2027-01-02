import { ORDER_CANCEL_REASON, ORDER_STATUS, OUTBOX_EVENT_TYPE } from '@datastore';
import { ORDER_PAYMENT_STATE } from './enums/workflow.enum';
import { OrderPaymentWorkflow } from './order-payment.workflow';

const after: Array<() => void> = [];
const CONTEXT = {
  transaction: { tx: true },
  actorId: 77,
  attempt: 1,
  afterCommit: (task: () => void) => after.push(task),
} as never;
const { RESERVED, CONFIRMING, CONFIRMED, CANCELLED, REFUND_PENDING, READY } = ORDER_PAYMENT_STATE;

function setup(state: ORDER_PAYMENT_STATE | undefined, stored: Record<string, unknown> = {}) {
  const workflows = {
    getByResource: jest
      .fn()
      .mockResolvedValue(state && { id: 1, state, resourceId: 5, context: stored }),
    update: jest.fn().mockResolvedValue(true),
  };
  const orders = { transition: jest.fn().mockResolvedValue(true) };
  const outboxEvents = { add: jest.fn().mockResolvedValue(undefined) };
  const reservations = { tryReserve: jest.fn().mockResolvedValue(true) };
  const updates = { publish: jest.fn() };
  const workflow = new OrderPaymentWorkflow(
    { dao: { workflows, orders, outboxEvents } } as never,
    { workflow: { stockHoldMaxSeconds: 180 } } as never,
    reservations as never,
    updates as never,
  );
  const run = (type: OUTBOX_EVENT_TYPE) =>
    workflow.handle({ type, resourceId: 5 } as never, CONTEXT);
  const rows = () => outboxEvents.add.mock.calls.map(([row]) => row);
  const emitted = () => rows().map((row) => row.type);
  return { workflows, orders, run, emitted, rows, reservations, updates };
}

describe('OrderPaymentWorkflow', () => {
  it('claims the events that move it', () => {
    expect(
      new OrderPaymentWorkflow({} as never, {} as never, {} as never, {} as never).events.sort(),
    ).toEqual(
      [
        OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
        OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
        OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
        OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED,
        OUTBOX_EVENT_TYPE.INVENTORY_RELEASED,
        OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED,
        OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK,
        OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED,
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
      [ORDER_STATUS.PENDING, ORDER_STATUS.CANCELLED],
      ORDER_STATUS.CONFIRMED,
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.ORDER_CONFIRMED]);
  });

  it('tells the browser the order was confirmed, but only after the commit', async () => {
    const { run, updates } = setup(CONFIRMING);
    after.length = 0;
    await run(OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED);
    expect(updates.publish).not.toHaveBeenCalled();
    after.forEach((task) => task());
    expect(updates.publish).toHaveBeenCalledWith(5);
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

  it('takes the stock again when paid after the hold ran out and the units are still there', async () => {
    const { workflows, reservations, run, emitted } = setup(CANCELLED, {
      cancelReason: ORDER_CANCEL_REASON.HOLD_EXPIRED,
    });
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(reservations.tryReserve).toHaveBeenCalledWith(5, 77, { tx: true });
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ from: [CANCELLED], to: CONFIRMING }),
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED]);
  });

  it('asks for a refund when paid after the hold ran out and the units are gone', async () => {
    const { workflows, reservations, run, emitted } = setup(CANCELLED, {
      cancelReason: ORDER_CANCEL_REASON.HOLD_EXPIRED,
    });
    reservations.tryReserve.mockResolvedValue(false);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ from: [CANCELLED], to: REFUND_PENDING }),
      77,
      { tx: true },
    );
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED]);
  });

  it('refunds without trying to retake stock when the order was cancelled for another reason', async () => {
    const { reservations, run, emitted } = setup(CANCELLED, {
      cancelReason: ORDER_CANCEL_REASON.OUT_OF_STOCK,
    });
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(reservations.tryReserve).not.toHaveBeenCalled();
    expect(emitted()).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED]);
  });

  it('ends the workflow when the refund is recorded', async () => {
    const { workflows, run } = setup(REFUND_PENDING);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        from: [REFUND_PENDING],
        to: ORDER_PAYMENT_STATE.REFUNDED,
        completed: true,
      }),
      77,
      { tx: true },
    );
  });

  describe('the hold', () => {
    const reservedAt = new Date(Date.now() - 60_000).toISOString();

    it('expires when the check finds the deadline passed: releases, cancels and drops the payment', async () => {
      const { orders, run, emitted, rows } = setup(RESERVED, {
        reservedAt,
        holdExpiresAt: new Date(Date.now() - 1_000).toISOString(),
      });
      await run(OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK);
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
        OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED,
      ]);
      expect(rows()[1].payload).toEqual({ orderId: '5', reason: ORDER_CANCEL_REASON.HOLD_EXPIRED });
    });

    it('tells the browser the order was cancelled, but only after the commit', async () => {
      const { run, updates } = setup(RESERVED, {
        reservedAt,
        holdExpiresAt: new Date(Date.now() - 1_000).toISOString(),
      });
      after.length = 0;
      await run(OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK);
      expect(updates.publish).not.toHaveBeenCalled();
      after.forEach((task) => task());
      expect(updates.publish).toHaveBeenCalledWith(5);
    });

    it('does nothing when the hold was stretched and is not due yet', async () => {
      const { workflows, run } = setup(RESERVED, {
        reservedAt,
        holdExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      });
      await run(OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK);
      expect(workflows.update).not.toHaveBeenCalled();
    });

    it('does nothing when the order already moved on', async () => {
      const { workflows, run } = setup(CONFIRMING, { holdExpiresAt: new Date(0).toISOString() });
      await run(OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK);
      expect(workflows.update).not.toHaveBeenCalled();
    });

    it('stretches the hold once to the cap and schedules a new check', async () => {
      const { workflows, run, rows } = setup(RESERVED, {
        reservedAt,
        holdExpiresAt: new Date(Date.parse(reservedAt) + 60_000).toISOString(),
      });
      await run(OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED);
      const capped = new Date(Date.parse(reservedAt) + 180_000).toISOString();
      expect(workflows.update).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          from: [RESERVED],
          to: RESERVED,
          context: { holdExpiresAt: capped, holdExtended: true },
        }),
        77,
        { tx: true },
      );
      expect(rows()).toEqual([
        expect.objectContaining({
          type: OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK,
          payload: { orderId: '5', dueAt: capped },
        }),
      ]);
    });

    it('does not stretch a hold that is already at the cap', async () => {
      const { workflows, run } = setup(RESERVED, {
        reservedAt,
        holdExpiresAt: new Date(Date.parse(reservedAt) + 180_000).toISOString(),
      });
      await run(OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED);
      expect(workflows.update).not.toHaveBeenCalled();
    });

    it('ignores the bank step starting when nothing is held', async () => {
      const { workflows, run } = setup(CANCELLED, { reservedAt });
      await run(OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED);
      expect(workflows.update).not.toHaveBeenCalled();
    });
  });

  it('ignores an order that has no workflow', async () => {
    const { workflows, run } = setup(undefined);
    await run(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    expect(workflows.update).not.toHaveBeenCalled();
  });
});
