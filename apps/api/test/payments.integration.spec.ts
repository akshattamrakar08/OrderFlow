// Runs the payment flow, with the order workflow and in-memory queues, against the real local MySQL with a fake provider. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';
process.env.MESSAGE_BROKER = 'MEMORY';
process.env.STOCK_HOLD_SECONDS = '1';
process.env.STOCK_HOLD_MAX_SECONDS = '4';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, like } from 'drizzle-orm';
import type { DatabaseConnection } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  INTEGRATION_PROVIDER,
  ORDER_CANCEL_REASON,
  ORDER_STATUS,
  WORKFLOW_RESOURCE_TYPE,
  WORKFLOW_TYPE,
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
import { InventoryMessageHandler } from '../src/inventory/inventory-message.handler';
import { MessageConsumer } from '../src/messaging/message-consumer.service';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.service';
import { PaymentMessageHandler } from '../src/payments/payment-message.handler';
import { ORDER_PAYMENT_STATE } from '../src/workflow/enums/workflow.enum';
import { WorkflowMessageHandler } from '../src/workflow/workflow-message.handler';
import { WorkflowService } from '../src/workflow/workflow.service';
import { processedMessages } from '../../../datastore/drizzle/schema/processed-messages.schema';
import { workflows } from '../../../datastore/drizzle/schema/workflows.schema';

const PREFIX = 'it-pay';

describe('payments (integration: real MySQL, fake provider)', () => {
  let app: INestApplication;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  let service: PaymentsService;
  let workflow: WorkflowService;
  let drain: () => Promise<void>;
  let settle: (done: () => Promise<boolean>) => Promise<void>;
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
      .where(eq(outboxEvents.resourceId, orderId));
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
    workflow = app.get(WorkflowService);
    const publisher = app.get(OutboxPublisher);
    const consumer = app.get(MessageConsumer);
    const handlers = [
      app.get(WorkflowMessageHandler),
      app.get(InventoryMessageHandler),
      app.get(PaymentMessageHandler),
    ];
    drain = async () => {
      for (let round = 0; round < 10; round++) {
        let moved = await publisher.publish();
        for (const handler of handlers) {
          moved += await consumer.poll(handler);
        }
        if (moved === 0) {
          return;
        }
      }
    };
    settle = async (done) => {
      for (let tries = 0; tries < 30; tries++) {
        await drain();
        if (await done()) {
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      throw new Error('The queues did not settle');
    };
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
            .where(inArray(outboxEvents.resourceId, orderIds))
        ).map((row) => row.id);
        if (eventIds.length > 0) {
          await connection.db
            .delete(outboxEventLogs)
            .where(inArray(outboxEventLogs.outboxEventId, eventIds));
        }
        await connection.db
          .delete(processedMessages)
          .where(inArray(processedMessages.eventId, eventIds));
        await connection.db.delete(outboxEvents).where(inArray(outboxEvents.resourceId, orderIds));
        await connection.db.delete(workflows).where(inArray(workflows.resourceId, orderIds));
        await connection.db.delete(payments).where(inArray(payments.orderId, orderIds));
        await connection.db.delete(orderItems).where(inArray(orderItems.orderId, orderIds));
        await connection.db.delete(orders).where(inArray(orders.id, orderIds));
      }
      await connection.db.delete(inventory).where(like(inventory.sku, `${PREFIX}-%`));
    } finally {
      await app.close();
    }
  });

  const stateOf = async (orderId: number) =>
    (
      await database.dao.workflows.getByResource(
        WORKFLOW_TYPE.ORDER_PAYMENT,
        WORKFLOW_RESOURCE_TYPE.ORDER,
        orderId,
      )
    )?.state;
  const statusOf = async (orderId: number) => (await database.dao.orders.getById(orderId))!.status;

  async function payingOrder(quantity: number, stockQuantity = 5) {
    const productId = await product(stockQuantity);
    const orderId = await order(productId, quantity);
    await service.start(actorId, orderId);
    const { id, providerRef } = await paymentOf(orderId);
    return { productId, orderId, id, providerRef };
  }

  function providerSays2(type: PAYMENT_EVENT, providerRef: string | null): Promise<void> {
    providerSays(type, providerRef);
    return service.handleWebhook(Buffer.from('{}'), 'sig');
  }

  it('holds nothing when payment starts, and the same start twice makes one payment', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);

    const [first, second] = await Promise.all([
      service.start(actorId, orderId),
      service.start(actorId, orderId),
    ]);

    expect(second.id).toBe(first.id);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0, quantity: 5 });
    expect(await paymentOf(orderId)).toMatchObject({
      status: PAYMENT_STATUS.PENDING,
      amount: 20_000,
      idempotencyKey: `payment-order-${orderId}-${(await database.dao.orders.getById(orderId))!.createdAt.getTime()}`,
    });
  });

  it('confirms the order and sells the stock after the provider says paid, once', async () => {
    const { productId, orderId, providerRef } = await payingOrder(2);
    await workflow.attemptPayment(actorId, orderId);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 2 });

    await providerSays2(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await providerSays2(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await settle(async () => (await stateOf(orderId)) === ORDER_PAYMENT_STATE.CONFIRMED);

    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.SUCCEEDED });
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 0, quantity: 3 });
    const types = await eventTypes(orderId);
    expect(types.filter((type) => type === OUTBOX_EVENT_TYPE.ORDER_CONFIRMED)).toHaveLength(1);
    expect(adapter.refund).not.toHaveBeenCalledWith(providerRef, expect.anything());
  });

  it('gives the stock back and cancels the order when the payment fails', async () => {
    const { productId, orderId, providerRef } = await payingOrder(2);
    await workflow.attemptPayment(actorId, orderId);

    await providerSays2(PAYMENT_EVENT.FAILED, providerRef);
    await settle(async () => (await item(productId)).reserved === 0);

    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.CANCELLED);
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await paymentOf(orderId)).toMatchObject({ status: PAYMENT_STATUS.FAILED });
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0 });
  });

  it('refuses the second buyer of the last unit before any money moves, and drops their payment', async () => {
    const productId = await product(1);
    const first = await order(productId, 1);
    const second = await order(productId, 1);
    await service.start(actorId, first);
    await service.start(actorId, second);
    const { providerRef } = await paymentOf(second);
    await workflow.attemptPayment(actorId, first);

    await expect(workflow.attemptPayment(actorId, second)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
    });
    await settle(async () => adapter.cancel.mock.calls.some(([ref]) => ref === providerRef));

    expect(await statusOf(second)).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 0, reserved: 1 });
    await expect(service.start(actorId, second)).rejects.toMatchObject({
      code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
    });
  });

  it('lets go of the stock and drops the payment when the hold runs out', async () => {
    const { productId, orderId, providerRef } = await payingOrder(2);
    await workflow.attemptPayment(actorId, orderId);

    await settle(async () => (await stateOf(orderId)) === ORDER_PAYMENT_STATE.CANCELLED);
    await settle(async () => adapter.cancel.mock.calls.some(([ref]) => ref === providerRef));

    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0 });
    const cancelled = (
      await connection.db.select().from(outboxEvents).where(eq(outboxEvents.resourceId, orderId))
    ).find((row) => row.type === OUTBOX_EVENT_TYPE.ORDER_CANCELLED);
    expect(cancelled?.payload).toMatchObject({ reason: ORDER_CANCEL_REASON.HOLD_EXPIRED });
  });

  it('stretches the hold once the bank step starts, so a slow customer is not cut off', async () => {
    const { orderId, providerRef } = await payingOrder(1);
    await workflow.attemptPayment(actorId, orderId);
    await providerSays2(PAYMENT_EVENT.ACTION_REQUIRED, providerRef);
    await drain();

    await new Promise((resolve) => setTimeout(resolve, 1_600));
    await drain();
    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.RESERVED);

    await providerSays2(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await settle(async () => (await stateOf(orderId)) === ORDER_PAYMENT_STATE.CONFIRMED);
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CONFIRMED);
  });

  it('confirms a late payment when the hold ran out but the units are still there', async () => {
    const { productId, orderId, providerRef } = await payingOrder(2);
    await workflow.attemptPayment(actorId, orderId);
    await settle(async () => (await stateOf(orderId)) === ORDER_PAYMENT_STATE.CANCELLED);

    await providerSays2(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await settle(async () => (await stateOf(orderId)) === ORDER_PAYMENT_STATE.CONFIRMED);

    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 0, quantity: 3 });
    expect(adapter.refund).not.toHaveBeenCalledWith(providerRef, expect.anything());
  });

  it('refunds a late payment when someone else took the units meanwhile', async () => {
    const productId = await product(1);
    const late = await order(productId, 1);
    await service.start(actorId, late);
    const { id, providerRef } = await paymentOf(late);
    await workflow.attemptPayment(actorId, late);
    await settle(async () => (await stateOf(late)) === ORDER_PAYMENT_STATE.CANCELLED);
    const taker = await order(productId, 1);
    await workflow.attemptPayment(actorId, taker);

    await providerSays2(PAYMENT_EVENT.SUCCEEDED, providerRef);
    await settle(async () => (await stateOf(late)) === ORDER_PAYMENT_STATE.REFUNDED);

    expect(adapter.refund).toHaveBeenCalledWith(providerRef, `refund-payment-${id}`);
    expect(await paymentOf(late)).toMatchObject({ status: PAYMENT_STATUS.REFUNDED });
    expect(await statusOf(late)).toBe(ORDER_STATUS.CANCELLED);
    expect(await eventTypes(late)).toContain(OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED);
    expect(await item(productId)).toMatchObject({ reserved: 1 });
  });
});
