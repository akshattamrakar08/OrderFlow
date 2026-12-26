// Integration tests against the real local MySQL (Floci). Run manually: `yarn test:integration`.
// They connect as the CRUD user from .env, and clean up every row they create.
import { and, eq, gte, inArray, sql } from 'drizzle-orm';
import { createDatabase, DrizzleDatabaseConnection } from '../client';
import { CONSUMER, ORDER_STATUS } from '../../enums/database.enum';
import { inventory } from '../schema/inventory.schema';
import { orderItems } from '../schema/order-items.schema';
import { orders } from '../schema/orders.schema';
import { processedMessages } from '../schema/processed-messages.schema';
import { executorFor } from '../utils/transaction.util';

const MARKER_CUSTOMER_ID = 987_654_321;
const MARKER_PRODUCT_IDS = [987_000_001, 987_000_002, 987_000_003];
const MARKER_EVENT_ID = 987_654_321;

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Run with: yarn test:integration (it loads .env)`);
  }
  return value;
}

/** Drizzle wraps driver errors; the MySQL error code is on the error or its cause. */
function mysqlErrorCode(error: unknown): string | undefined {
  let current: unknown = error;
  while (current && typeof current === 'object') {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string' && code.startsWith('ER_')) {
      return code;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

async function failureCode(work: Promise<unknown>): Promise<string | undefined> {
  try {
    await work;
  } catch (error) {
    return mysqlErrorCode(error) ?? 'UNKNOWN';
  }
  return undefined;
}

describe('MySQL datastore (integration)', () => {
  let connection: DrizzleDatabaseConnection;
  let db: DrizzleDatabaseConnection['db'];

  const insertOrder = async (): Promise<number> => {
    const [result] = await db
      .insert(orders)
      .values({ customerId: MARKER_CUSTOMER_ID, totalAmount: 100 });
    return result.insertId;
  };

  const cleanUp = async (): Promise<void> => {
    const markerOrders = db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.customerId, MARKER_CUSTOMER_ID));
    await db.delete(orderItems).where(inArray(orderItems.orderId, markerOrders));
    await db.delete(orders).where(eq(orders.customerId, MARKER_CUSTOMER_ID));
    await db.delete(processedMessages).where(eq(processedMessages.eventId, MARKER_EVENT_ID));
    await db.delete(inventory).where(inArray(inventory.productId, MARKER_PRODUCT_IDS));
  };

  beforeAll(() => {
    connection = createDatabase({
      host: requiredEnv('DB_HOST'),
      port: Number(requiredEnv('DB_PORT')),
      user: requiredEnv('DB_USER'),
      password: requiredEnv('DB_PASSWORD'),
      database: requiredEnv('DB_NAME'),
      poolSize: 10,
    }) as DrizzleDatabaseConnection;
    db = connection.db;
  });

  beforeEach(() => cleanUp());
  afterAll(async () => {
    await cleanUp();
    await connection.close();
  });

  it('answers a ping', async () => {
    await expect(connection.ping()).resolves.toBeUndefined();
  });

  it('starts every table at its own offset of 10^13', async () => {
    const [rows] = await db.execute<{ table_name: string; auto_increment: string }[] & never>(
      sql`select table_name, auto_increment from information_schema.tables
          where table_schema = database() and table_name in
          ('orders','order_items','inventory','payments','outbox_events','processed_messages','workflow_instances')`,
    );
    const offsets = Object.fromEntries(
      (rows as unknown as { TABLE_NAME: string; AUTO_INCREMENT: string }[]).map((row) => [
        row.TABLE_NAME,
        Number(row.AUTO_INCREMENT),
      ]),
    );
    expect(offsets).toEqual({
      orders: expect.any(Number),
      order_items: expect.any(Number),
      inventory: expect.any(Number),
      payments: expect.any(Number),
      outbox_events: expect.any(Number),
      processed_messages: expect.any(Number),
      workflow_instances: expect.any(Number),
    });
    const expectedMinimum = {
      orders: 1,
      order_items: 2,
      inventory: 3,
      payments: 4,
      outbox_events: 5,
      processed_messages: 6,
      workflow_instances: 7,
    };
    for (const [table, multiple] of Object.entries(expectedMinimum)) {
      expect(offsets[table]).toBeGreaterThanOrEqual(multiple * 10 ** 13);
    }
  });

  describe('transactions', () => {
    it('commits when the work resolves', async () => {
      await connection.runInTransaction(async (transaction) => {
        await executorFor(db, transaction)
          .insert(orders)
          .values({ customerId: MARKER_CUSTOMER_ID, totalAmount: 1 });
      });
      const rows = await db.select().from(orders).where(eq(orders.customerId, MARKER_CUSTOMER_ID));
      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe(ORDER_STATUS.PENDING);
    });

    it('rolls everything back when the work throws', async () => {
      await expect(
        connection.runInTransaction(async (transaction) => {
          await executorFor(db, transaction)
            .insert(orders)
            .values({ customerId: MARKER_CUSTOMER_ID, totalAmount: 1 });
          throw new Error('fail after insert');
        }),
      ).rejects.toThrow('fail after insert');
      const rows = await db.select().from(orders).where(eq(orders.customerId, MARKER_CUSTOMER_ID));
      expect(rows).toHaveLength(0);
    });
  });

  describe('constraints that protect reliability', () => {
    it('rejects the same (consumer, event) twice, which is the idempotency guard', async () => {
      const message = { consumer: CONSUMER.PAYMENT_WORKER, eventId: MARKER_EVENT_ID };
      await db.insert(processedMessages).values(message);
      expect(await failureCode(db.insert(processedMessages).values(message))).toBe('ER_DUP_ENTRY');
    });

    it('allows the same event for a different consumer', async () => {
      await db
        .insert(processedMessages)
        .values({ consumer: CONSUMER.PAYMENT_WORKER, eventId: MARKER_EVENT_ID });
      await expect(
        db
          .insert(processedMessages)
          .values({ consumer: CONSUMER.INVENTORY_WORKER, eventId: MARKER_EVENT_ID }),
      ).resolves.toBeDefined();
    });

    it('rejects an order item for an order that does not exist', async () => {
      const code = await failureCode(
        db.insert(orderItems).values({ orderId: 1, productId: 1, quantity: 1, unitPrice: 1 }),
      );
      expect(code).toBe('ER_NO_REFERENCED_ROW');
    });

    it('rejects a quantity of zero', async () => {
      const orderId = await insertOrder();
      const code = await failureCode(
        db.insert(orderItems).values({ orderId, productId: 1, quantity: 0, unitPrice: 1 }),
      );
      expect(code).toBe('ER_CHECK_CONSTRAINT_VIOLATED');
    });

    it('rejects a status that is not in the enum', async () => {
      const code = await failureCode(
        db.execute(
          sql`insert into orders (customer_id, status, total_amount) values (${MARKER_CUSTOMER_ID}, 'BOGUS', 1)`,
        ),
      );
      expect(code).toBeDefined();
    });

    it('allows one inventory row per product', async () => {
      await db.insert(inventory).values({ productId: MARKER_PRODUCT_IDS[0], available: 1 });
      const code = await failureCode(
        db.insert(inventory).values({ productId: MARKER_PRODUCT_IDS[0], available: 1 }),
      );
      expect(code).toBe('ER_DUP_ENTRY');
    });
  });

  describe('inventory reservation under concurrency', () => {
    const reserveOne = async (productId: number): Promise<boolean> => {
      const [result] = await db
        .update(inventory)
        .set({
          available: sql`${inventory.available} - 1`,
          reserved: sql`${inventory.reserved} + 1`,
        })
        .where(and(eq(inventory.productId, productId), gte(inventory.available, 1)));
      return result.affectedRows === 1;
    };

    it('lets exactly one of many buyers take the last item', async () => {
      const productId = MARKER_PRODUCT_IDS[1];
      await db.insert(inventory).values({ productId, available: 1 });
      const outcomes = await Promise.all(Array.from({ length: 20 }, () => reserveOne(productId)));
      expect(outcomes.filter(Boolean)).toHaveLength(1);
      const [row] = await db.select().from(inventory).where(eq(inventory.productId, productId));
      expect(row).toMatchObject({ available: 0, reserved: 1 });
    });

    it('never reserves more than the stock, whatever the demand', async () => {
      const productId = MARKER_PRODUCT_IDS[2];
      await db.insert(inventory).values({ productId, available: 5 });
      const outcomes = await Promise.all(Array.from({ length: 30 }, () => reserveOne(productId)));
      expect(outcomes.filter(Boolean)).toHaveLength(5);
      const [row] = await db.select().from(inventory).where(eq(inventory.productId, productId));
      expect(row).toMatchObject({ available: 0, reserved: 5 });
    });
  });

  describe('least privilege of the application user', () => {
    it('cannot change the schema', async () => {
      expect(await failureCode(db.execute(sql`create table zz_should_not_exist (id int)`))).toBe(
        'ER_TABLEACCESS_DENIED_ERROR',
      );
      expect(await failureCode(db.execute(sql`drop table orders`))).toBe(
        'ER_TABLEACCESS_DENIED_ERROR',
      );
      expect(await failureCode(db.execute(sql`alter table orders add column zz int`))).toBe(
        'ER_TABLEACCESS_DENIED_ERROR',
      );
    });
  });
});
