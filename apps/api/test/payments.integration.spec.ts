// Runs the payment flow against the real local MySQL with a fake provider. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, like } from 'drizzle-orm';
import type { DatabaseConnection } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  INTEGRATION_PROVIDER,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  PAYMENT_STATUS,
  SYSTEM_COMPONENT,
} from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { inventory } from '../../../datastore/drizzle/schema/inventory.schema';
import { orderItems } from '../../../datastore/drizzle/schema/order-items.schema';
import { orders } from '../../../datastore/drizzle/schema/orders.schema';
import { outboxEventLogs } from '../../../datastore/drizzle/schema/outbox-event-logs.schema';
import { outboxEvents } from '../../../datastore/drizzle/schema/outbox-events.schema';
import { payments } from '../../../datastore/drizzle/schema/payments.schema';
import { AppModule } from '../src/app.module';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';
import { InventoryService } from '../src/inventory/inventory.service';
import { OrdersService } from '../src/orders/orders.service';
import { PAYMENT_ADAPTER, PAYMENT_EVENT } from '../src/payments/enums/payments.enum';
import { PaymentsService } from '../src/payments/payments.service';

const PREFIX = 'it-pay';

describe('payments (integration: real MySQL, fake provider)', () => {
  let app: INestApplication;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  let service: PaymentsService;
  let stock: InventoryService;
  let placing: OrdersService;
  let actorId: number;
  let refCounter = 0;
  const productIds: number[] = [];
  const orderIds: number[] = [];

  const adapter = {
    provider: INTEGRATION_PROVIDER.STRIPE,
    createPayment: jest.fn(() =>
      Promise.resolve({
        providerRef: `${PREFIX}-ref-${Date.now()}-${++refCounter}`,
        clientSecret: 's',
      }),
    ),
    ensureCustomer: jest.fn((userId: number) =>
      Promise.resolve(`${PREFIX}-cus-${Date.now()}-${userId}`),
    ),
    listMethods: jest.fn().mockResolvedValue([]),
    createCustomerSession: jest.fn().mockResolvedValue('cuss'),
    getClientSecret: jest.fn().mockResolvedValue('s'),
    cancel: jest.fn().mockResolvedValue(undefined),
    refund: jest.fn().mockResolvedValue(undefined),
    parseEvent: jest.fn(),
  };

  async function product(quantity: number): Promise<number> {
    const id = await stock.add(actorId, {
      sku: `${PREFIX}-${Date.now()}-${productIds.length}`,
      name: 'Item',
      unitPrice: 10_000,
      quantity,
    });
    productIds.push(id);
    return id;
  }

  async function order(productId: number, quantity: number): Promise<number> {
    const id = await placing.add(actorId, `${PREFIX}-${Date.now()}-${orderIds.length}`, {
      items: [{ productId, quantity }],
    });
    orderIds.push(id);
    return id;
  }

  async function paymentOf(orderId: number) {
    return (await database.dao.payments.getByOrderId(orderId))!;
  }

  async function item(productId: number) {
    return (await database.dao.inventory.getByIds([productId]))[0];
  }

  async function eventTypes(orderId: number): Promise<string[]> {
    const rows = await connection.db
      .select()
      .from(outboxEvents)
      .where(eq(outboxEvents.aggregateId, orderId));
    return rows.map((row) => row.type).sort();
  }

  function providerSays(type: PAYMENT_EVENT, providerRef: string | null): void {
    adapter.parseEvent.mockReturnValue({ type, providerRef });
  }

  beforeAll(async () => {
    process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PAYMENT_ADAPTER)
      .useValue(adapter)
      .compile();
    app = moduleRef.createNestApplication();
    await app.init();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
    service = app.get(PaymentsService);
    stock = new InventoryService(database);
    placing = new OrdersService(database);

    const apiUser = await database.dao.systemUsers.getByComponent(SYSTEM_COMPONENT.API);
    const link = await database.dao.userIdentityAssociations.getByResource(
      BEHAVIOUR_TYPE.SYSTEM,
      apiUser!.id,
    );
    actorId = link!.userIdentityId;
  });

  afterAll(async () => {
    try {
      if (orderIds.length > 0) {
        const eventIds = (
          await connection.db
            .select({ id: outboxEvents.id })
            .from(outboxEvents)
            .where(inArray(outboxEvents.aggregateId, orderIds))
        ).map((row) => row.id);
        if (eventIds.length > 0) {
          await connection.db
            .delete(outboxEventLogs)
            .where(inArray(outboxEventLogs.outboxEventId, eventIds));
        }
        await connection.db.delete(outboxEvents).where(inArray(outboxEvents.aggregateId, orderIds));
        await connection.db.delete(payments).where(inArray(payments.orderId, orderIds));
        await connection.db.delete(orderItems).where(inArray(orderItems.orderId, orderIds));
        await connection.db.delete(orders).where(inArray(orders.id, orderIds));
      }
      await connection.db.delete(inventory).where(like(inventory.sku, `${PREFIX}-%`));
    } finally {
      await app.close();
    }
  });

  it('holds the stock when payment starts, and the same start twice holds it once', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);

    const [first, second] = await Promise.all([
      service.start(actorId, orderId),
      service.start(actorId, orderId),
    ]);

    expect(second.id).toBe(first.id);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 2, quantity: 5 });
    expect(await paymentOf(orderId)).toMatchObject({
      status: PAYMENT_STATUS.PENDING,
      amount: 20_000,
      idempotencyKey: `payment-order-${orderId}-${(await database.dao.orders.getById(orderId))!.createdAt.getTime()}`,
    });
  });

  it('sells the stock, confirms the order and records the events when the provider says paid, once', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);
    await service.start(actorId, orderId);
    const { providerRef } = await paymentOf(orderId);

    providerSays(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await service.handleWebhook(Buffer.from('{}'), 'sig');
    await service.handleWebhook(Buffer.from('{}'), 'sig');

    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.SUCCEEDED });
    expect((await database.dao.orders.getById(orderId))!.status).toBe(ORDER_STATUS.CONFIRMED);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 0, quantity: 3 });
    expect(await eventTypes(orderId)).toEqual(
      [
        OUTBOX_EVENT_TYPE.ORDER_CONFIRMED,
        OUTBOX_EVENT_TYPE.ORDER_CREATED,
        OUTBOX_EVENT_TYPE.PAYMENT_INITIATED,
        OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
      ].sort(),
    );
  });

  it('gives the stock back and cancels the order when the payment fails', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 3);
    await service.start(actorId, orderId);
    const { providerRef } = await paymentOf(orderId);

    providerSays(PAYMENT_EVENT.FAILED, providerRef);
    await service.handleWebhook(Buffer.from('{}'), 'sig');
    await service.handleWebhook(Buffer.from('{}'), 'sig');

    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.FAILED });
    expect((await database.dao.orders.getById(orderId))!.status).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0, quantity: 5 });
    expect(await eventTypes(orderId)).toContain(OUTBOX_EVENT_TYPE.PAYMENT_FAILED);
  });

  it('lets go of the stock when the time to pay runs out', async () => {
    const productId = await product(4);
    const orderId = await order(productId, 4);
    await service.start(actorId, orderId);
    const { id } = await paymentOf(orderId);
    await connection.db
      .update(payments)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(payments.id, id));

    await service.expireDue();

    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.EXPIRED });
    expect((await database.dao.orders.getById(orderId))!.status).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 4, reserved: 0 });
    expect(await eventTypes(orderId)).toContain(OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED);
    await expect(service.start(actorId, orderId)).rejects.toMatchObject({
      code: ERROR_CODE.PAYMENT_EXPIRED,
    });
  });

  it('refunds money that arrives after the time ran out', async () => {
    const productId = await product(2);
    const orderId = await order(productId, 1);
    await service.start(actorId, orderId);
    const { id, providerRef } = await paymentOf(orderId);
    await connection.db
      .update(payments)
      .set({ expiresAt: new Date(Date.now() - 1_000) })
      .where(eq(payments.id, id));
    await service.expireDue();

    providerSays(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await service.handleWebhook(Buffer.from('{}'), 'sig');

    expect(adapter.refund).toHaveBeenCalledWith(providerRef, `refund-payment-${id}`);
    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.REFUNDED });
    expect(await eventTypes(orderId)).toContain(OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED);
    expect(await item(productId)).toMatchObject({ available: 2, reserved: 0, quantity: 2 });
  });

  it('lets only one of two orders hold the last unit', async () => {
    const productId = await product(1);
    const first = await order(productId, 1);
    const second = await order(productId, 1);

    const results = await Promise.allSettled([
      service.start(actorId, first),
      service.start(actorId, second),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const refused = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    expect([ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK, ERROR_CODE.PAYMENT_STOCK_CHANGED]).toContain(
      (refused.reason as { code: number }).code,
    );
    expect(await item(productId)).toMatchObject({ available: 0, reserved: 1 });
  });

  describe('outbox queue', () => {
    it('hands out each event once, oldest first, and gives up after repeated failures', async () => {
      const productId = await product(5);
      const orderId = await order(productId, 1);
      const { outboxEvents: queue } = database.dao;
      const mine = async (maxAttempts = 5) =>
        (await queue.getPending(1_000, maxAttempts)).filter((row) => row.aggregateId === orderId);

      const [created] = await mine();
      expect(created.type).toBe(OUTBOX_EVENT_TYPE.ORDER_CREATED);

      await queue.recordFailure(created.id, actorId);
      await queue.recordFailure(created.id, actorId);
      expect((await mine())[0]).toMatchObject({ id: created.id, attempts: 2 });
      expect(await mine(2)).toHaveLength(0);

      await database.dao.outboxEventLogs.add({
        outboxEventId: created.id,
        channel: 'EMAIL' as never,
        status: 'FAILED' as never,
        attempt: 1,
        detail: 'smtp down',
        durationMs: 5,
        createdBy: actorId,
        updatedBy: actorId,
      });
      expect(await database.dao.outboxEventLogs.getByEvent(created.id)).toMatchObject([
        { channel: 'EMAIL', status: 'FAILED', attempt: 1, detail: 'smtp down', durationMs: 5 },
      ]);

      expect(await queue.markPublished(created.id, actorId)).toBe(true);
      expect(await queue.markPublished(created.id, actorId)).toBe(false);
      expect(await mine()).toHaveLength(0);
    });
  });
});
