import { DatabaseError, ORDER_CANCEL_REASON, ORDER_STATUS, OUTBOX_EVENT_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { ORDER_PAYMENT_STATE } from './enums/workflow.enum';
import { WorkflowService } from './workflow.service';

const TX = { tx: true };

function setup(options: { order?: object | null; workflow?: object | null } = {}) {
  const order =
    options.order === null
      ? undefined
      : { id: 5, userIdentityId: 77, status: ORDER_STATUS.PENDING, ...options.order };
  const found =
    options.workflow === null
      ? undefined
      : { id: 1, resourceId: 5, state: ORDER_PAYMENT_STATE.READY, ...options.workflow };
  const workflows = {
    getByResource: jest.fn().mockResolvedValue(found),
    add: jest.fn().mockResolvedValue({ id: 1, resourceId: 5, state: ORDER_PAYMENT_STATE.READY }),
    update: jest.fn().mockResolvedValue(true),
  };
  const orders = {
    getById: jest.fn().mockResolvedValue(order),
    transition: jest.fn().mockResolvedValue(true),
  };
  const outboxEvents = { add: jest.fn().mockResolvedValue(undefined) };
  const database = {
    dao: { workflows, orders, outboxEvents },
    runInTransaction: jest.fn((work: (tx: unknown) => Promise<unknown>) => work(TX)),
  };
  const reservations = { reserve: jest.fn().mockResolvedValue(undefined) };
  const config = { workflow: { stockHoldSeconds: 60 } };
  const updates = { publish: jest.fn() };
  const service = new WorkflowService(
    database as never,
    config as never,
    reservations as never,
    updates as never,
  );
  const emitted = () => outboxEvents.add.mock.calls.map(([row]) => row.type);
  return { service, workflows, orders, reservations, emitted, outboxEvents, updates };
}

describe('WorkflowService.attemptPayment', () => {
  it('starts the workflow, holds the stock and records the hold deadline', async () => {
    const { service, workflows, reservations, emitted } = setup({ workflow: null });
    await service.attemptPayment(77, 5);
    expect(workflows.add).toHaveBeenCalledWith(
      expect.objectContaining({ resourceId: 5, state: ORDER_PAYMENT_STATE.READY, createdBy: 77 }),
    );
    expect(reservations.reserve).toHaveBeenCalledWith(5, 77, TX);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({
        from: [ORDER_PAYMENT_STATE.READY],
        to: ORDER_PAYMENT_STATE.RESERVED,
        context: expect.objectContaining({ holdExpiresAt: expect.any(String) }),
      }),
      77,
      TX,
    );
    expect(emitted()).toEqual([
      OUTBOX_EVENT_TYPE.INVENTORY_RESERVED,
      OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK,
    ]);
  });

  it('does nothing when the hold already stands', async () => {
    const { service, reservations } = setup({ workflow: { state: ORDER_PAYMENT_STATE.RESERVED } });
    await service.attemptPayment(77, 5);
    expect(reservations.reserve).not.toHaveBeenCalled();
  });

  it('cancels the order and throws 409 when the stock is gone', async () => {
    const { service, reservations, workflows, orders, outboxEvents, updates } = setup();
    reservations.reserve.mockRejectedValue(
      new DomainError(ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK, 'short'),
    );
    await expect(service.attemptPayment(77, 5)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
    });
    expect(updates.publish).toHaveBeenCalledWith(5);
    expect(workflows.update).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ to: ORDER_PAYMENT_STATE.CANCELLED, completed: true }),
      77,
      TX,
    );
    expect(orders.transition).toHaveBeenCalledWith(
      5,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CANCELLED,
      77,
      TX,
    );
    const rows = outboxEvents.add.mock.calls.map(([row]) => row);
    expect(rows.map((row) => row.type)).toEqual([
      OUTBOX_EVENT_TYPE.INVENTORY_RESERVATION_FAILED,
      OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED,
      OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    ]);
    expect(rows[2].payload).toEqual({ orderId: '5', reason: ORDER_CANCEL_REASON.OUT_OF_STOCK });
  });

  it('does not cancel for an error that is not a shortage', async () => {
    const { service, reservations, orders } = setup();
    reservations.reserve.mockRejectedValue(new Error('db down'));
    await expect(service.attemptPayment(77, 5)).rejects.toThrow('db down');
    expect(orders.transition).not.toHaveBeenCalled();
  });

  it('hides an order that belongs to someone else, or does not exist', async () => {
    await expect(
      setup({ order: { userIdentityId: 1 } }).service.attemptPayment(77, 5),
    ).rejects.toMatchObject({
      code: ERROR_CODE.ORDER_NOT_FOUND,
    });
    await expect(setup({ order: null }).service.attemptPayment(77, 5)).rejects.toMatchObject({
      code: ERROR_CODE.ORDER_NOT_FOUND,
    });
  });

  it('refuses an order that is no longer waiting for payment', async () => {
    const ended = setup({ workflow: { state: ORDER_PAYMENT_STATE.CANCELLED } });
    await expect(ended.service.attemptPayment(77, 5)).rejects.toMatchObject({
      code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
    });
    const cancelled = setup({ order: { status: ORDER_STATUS.CANCELLED }, workflow: null });
    await expect(cancelled.service.attemptPayment(77, 5)).rejects.toMatchObject({
      code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
    });
  });

  it('uses the workflow another request started at the same moment', async () => {
    const { service, workflows, reservations } = setup({ workflow: null });
    workflows.getByResource
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce({ id: 1, resourceId: 5, state: ORDER_PAYMENT_STATE.READY });
    workflows.add.mockRejectedValue(
      new DatabaseError(ERROR_CODE.DATABASE_DUPLICATE_ENTRY, 'workflows.add'),
    );
    await service.attemptPayment(77, 5);
    expect(reservations.reserve).toHaveBeenCalled();
  });
});
