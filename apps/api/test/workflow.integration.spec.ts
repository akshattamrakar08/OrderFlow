// Runs the reserve-first order workflow against the real local MySQL, with the in-memory broker. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';
process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';
process.env.MESSAGE_BROKER = 'MEMORY';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, like } from 'drizzle-orm';
import type { DatabaseConnection } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  ORDER_CANCEL_REASON,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  RESOURCE_TYPE,
  SYSTEM_COMPONENT,
  WORKFLOW_RESOURCE_TYPE,
  WORKFLOW_TYPE,
} from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { inventory } from '../../../datastore/drizzle/schema/inventory.schema';
import { orderItems } from '../../../datastore/drizzle/schema/order-items.schema';
import { orders } from '../../../datastore/drizzle/schema/orders.schema';
import { outboxEvents } from '../../../datastore/drizzle/schema/outbox-events.schema';
import { processedMessages } from '../../../datastore/drizzle/schema/processed-messages.schema';
import { workflows } from '../../../datastore/drizzle/schema/workflows.schema';
import { AppModule } from '../src/app.module';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';
import { InventoryMessageHandler } from '../src/inventory/inventory-message.handler';
import { InventoryService } from '../src/inventory/inventory.service';
import { MessageConsumer } from '../src/messaging/message-consumer.service';
import { OrdersService } from '../src/orders/orders.service';
import { OutboxPublisher } from '../src/outbox/outbox-publisher.service';
import { ORDER_PAYMENT_STATE } from '../src/workflow/enums/workflow.enum';
import { WorkflowMessageHandler } from '../src/workflow/workflow-message.handler';
import { WorkflowService } from '../src/workflow/workflow.service';

const PREFIX = 'it-wf';

describe('order workflow (integration: real MySQL, in-memory queues)', () => {
  let app: INestApplication;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  let stock: InventoryService;
  let placing: OrdersService;
  let workflow: WorkflowService;
  let drain: () => Promise<void>;
  let actorId: number;
  const productIds: number[] = [];
  const orderIds: number[] = [];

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

  const item = async (productId: number) => (await database.dao.inventory.getByIds([productId]))[0];
  const stateOf = async (orderId: number) =>
    (
      await database.dao.workflows.getByResource(
        WORKFLOW_TYPE.ORDER_PAYMENT,
        WORKFLOW_RESOURCE_TYPE.ORDER,
        orderId,
      )
    )?.state;
  const statusOf = async (orderId: number) => (await database.dao.orders.getById(orderId))!.status;
  const eventRows = (orderId: number) =>
    connection.db.select().from(outboxEvents).where(eq(outboxEvents.resourceId, orderId));
  const eventTypes = async (orderId: number) =>
    (await eventRows(orderId)).map((row) => row.type as string);

  function providerSays(orderId: number, type: OUTBOX_EVENT_TYPE): Promise<void> {
    return database.dao.outboxEvents.add({
      resourceType: RESOURCE_TYPE.ORDER,
      resourceId: orderId,
      type,
      payload: { orderId: String(orderId) },
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
    stock = new InventoryService(database);
    placing = new OrdersService(database);
    workflow = app.get(WorkflowService);

    const publisher = app.get(OutboxPublisher);
    const consumer = app.get(MessageConsumer);
    const handlers = [app.get(WorkflowMessageHandler), app.get(InventoryMessageHandler)];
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
            .delete(processedMessages)
            .where(inArray(processedMessages.eventId, eventIds));
        }
        await connection.db.delete(outboxEvents).where(inArray(outboxEvents.resourceId, orderIds));
        await connection.db.delete(workflows).where(inArray(workflows.resourceId, orderIds));
        await connection.db.delete(orderItems).where(inArray(orderItems.orderId, orderIds));
        await connection.db.delete(orders).where(inArray(orders.id, orderIds));
      }
      await connection.db.delete(inventory).where(like(inventory.sku, `${PREFIX}-%`));
    } finally {
      await app.close();
    }
  });

  it('holds the stock when Pay is pressed, and pressing it again holds it once', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0 });

    await workflow.attemptPayment(actorId, orderId);
    await workflow.attemptPayment(actorId, orderId);

    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.RESERVED);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 2, quantity: 5 });
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.PENDING);
  });

  it('commits the stock and confirms the order when the payment succeeds, once', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);
    await workflow.attemptPayment(actorId, orderId);

    await providerSays(orderId, OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    await providerSays(orderId, OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    await drain();

    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.CONFIRMED);
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CONFIRMED);
    expect(await item(productId)).toMatchObject({ available: 3, reserved: 0, quantity: 3 });
    const types = await eventTypes(orderId);
    expect(types.filter((type) => type === OUTBOX_EVENT_TYPE.ORDER_CONFIRMED)).toHaveLength(1);
    expect(types).toEqual(
      expect.arrayContaining([
        OUTBOX_EVENT_TYPE.INVENTORY_RESERVED,
        OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED,
        OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED,
      ]),
    );
  });

  it('releases the stock and cancels the order when the payment fails', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 2);
    await workflow.attemptPayment(actorId, orderId);

    await providerSays(orderId, OUTBOX_EVENT_TYPE.PAYMENT_FAILED);
    await drain();

    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.CANCELLED);
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0, quantity: 5 });
    const cancelled = (await eventRows(orderId)).find(
      (row) => row.type === OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    );
    expect(cancelled?.payload).toMatchObject({ reason: ORDER_CANCEL_REASON.PAYMENT_FAILED });
  });

  it('marks a payment that succeeds after the order was cancelled for refund', async () => {
    const productId = await product(5);
    const orderId = await order(productId, 1);
    await workflow.attemptPayment(actorId, orderId);
    await providerSays(orderId, OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED);
    await drain();

    await providerSays(orderId, OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED);
    await drain();

    expect(await stateOf(orderId)).toBe(ORDER_PAYMENT_STATE.REFUND_PENDING);
    expect(await statusOf(orderId)).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 5, reserved: 0 });
  });

  it('cancels the order and touches no stock when the units are gone', async () => {
    const productId = await product(1);
    const first = await order(productId, 1);
    const second = await order(productId, 1);
    await workflow.attemptPayment(actorId, first);

    await expect(workflow.attemptPayment(actorId, second)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
    });

    expect(await stateOf(second)).toBe(ORDER_PAYMENT_STATE.CANCELLED);
    expect(await statusOf(second)).toBe(ORDER_STATUS.CANCELLED);
    expect(await item(productId)).toMatchObject({ available: 0, reserved: 1 });
    const cancelled = (await eventRows(second)).find(
      (row) => row.type === OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
    );
    expect(cancelled?.payload).toMatchObject({ reason: ORDER_CANCEL_REASON.OUT_OF_STOCK });
    await expect(workflow.attemptPayment(actorId, second)).rejects.toMatchObject({
      code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
    });
  });

  it('never sells more than exists when many buyers press Pay at once', async () => {
    const productId = await product(3);
    const buyers: number[] = [];
    for (let buyer = 0; buyer < 8; buyer++) {
      buyers.push(await order(productId, 1));
    }

    const results = await Promise.allSettled(
      buyers.map((orderId) => workflow.attemptPayment(actorId, orderId)),
    );

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(5);
    expect(await item(productId)).toMatchObject({ available: 0, reserved: 3, quantity: 3 });
  });
});
