// Integration tests against the real local MySQL (Floci). Run manually: `yarn test:integration`.
// They connect as the CRUD user from .env, and clean up every row they create.
import { and, eq, gte, inArray, like, sql } from 'drizzle-orm';
import { createDatabase, DrizzleDatabaseConnection } from '../client';
import {
  ADDRESS_RESOURCE_TYPE,
  ADDRESS_TYPE,
  BEHAVIOUR_TYPE,
  CONSUMER,
  CUSTOMER_STATUS,
  NOTIFICATION_CHANNEL,
  ORDER_STATUS,
  SYSTEM_COMPONENT,
  USER_IDENTITY_STATUS,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
  VERIFICATION_STATUS,
} from '../../enums/database.enum';
import { addressAssociations } from '../schema/address-associations.schema';
import { addresses } from '../schema/addresses.schema';
import { currencies } from '../schema/currencies.schema';
import { customers } from '../schema/customers.schema';
import { inventory } from '../schema/inventory.schema';
import { orderItems } from '../schema/order-items.schema';
import { orders } from '../schema/orders.schema';
import { processedMessages } from '../schema/processed-messages.schema';
import { systemUsers } from '../schema/system-users.schema';
import { userIdentities } from '../schema/user-identities.schema';
import { userIdentityAssociations } from '../schema/user-identity-associations.schema';
import { verificationChallenges } from '../schema/verification-challenges.schema';
import { executorFor } from '../utils/transaction.util';

const ACTOR_ID = 80_000_000_000_000;
const by = { createdBy: ACTOR_ID, updatedBy: ACTOR_ID };

const MARKER_COGNITO_SUB = 'integration-test-identity';
const MARKER_EMAIL = 'integration-test@example.com';
const MARKER_PHONE = '+15550000001';
const MARKER_SKUS = ['it-db-sku-1', 'it-db-sku-2', 'it-db-sku-3'];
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
  let userIdentityId: number;
  let customerId: number;
  let currencyId: number;

  const insertIdentity = async (
    values: Partial<typeof userIdentities.$inferInsert> = {},
  ): Promise<number> => {
    const [result] = await db
      .insert(userIdentities)
      .values({ ...by, cognitoSub: MARKER_COGNITO_SUB, email: MARKER_EMAIL, ...values });
    return result.insertId;
  };

  /** A full customer: identity, customer profile and the association between them. */
  const insertCustomer = async (): Promise<{ identityId: number; customerId: number }> => {
    const identityId = await insertIdentity();
    const [customer] = await db.insert(customers).values({ ...by });
    await db.insert(userIdentityAssociations).values({
      ...by,
      userIdentityId: identityId,
      resourceType: BEHAVIOUR_TYPE.CUSTOMER,
      resourceId: customer.insertId,
    });
    return { identityId, customerId: customer.insertId };
  };

  const insertOrder = async (): Promise<number> => {
    const [result] = await db
      .insert(orders)
      .values({ ...by, userIdentityId, currencyId, totalAmount: 100 });
    return result.insertId;
  };

  const cleanUp = async (): Promise<void> => {
    const markerIdentities = db
      .select({ id: userIdentities.id })
      .from(userIdentities)
      .where(like(userIdentities.cognitoSub, `${MARKER_COGNITO_SUB}%`));
    const markerCustomers = db
      .select({ id: userIdentityAssociations.resourceId })
      .from(userIdentityAssociations)
      .where(
        and(
          eq(userIdentityAssociations.resourceType, BEHAVIOUR_TYPE.CUSTOMER),
          inArray(userIdentityAssociations.userIdentityId, markerIdentities),
        ),
      );
    const markerOrders = db
      .select({ id: orders.id })
      .from(orders)
      .where(inArray(orders.userIdentityId, markerIdentities));
    await db.delete(orderItems).where(inArray(orderItems.orderId, markerOrders));
    await db.delete(orders).where(inArray(orders.userIdentityId, markerIdentities));
    const customerIds = (await markerCustomers).map((row) => row.id);
    if (customerIds.length > 0) {
      const links = await db
        .select({ addressId: addressAssociations.addressId })
        .from(addressAssociations)
        .where(
          and(
            eq(addressAssociations.resourceType, ADDRESS_RESOURCE_TYPE.CUSTOMER),
            inArray(addressAssociations.resourceId, customerIds),
          ),
        );
      await db
        .delete(addressAssociations)
        .where(
          and(
            eq(addressAssociations.resourceType, ADDRESS_RESOURCE_TYPE.CUSTOMER),
            inArray(addressAssociations.resourceId, customerIds),
          ),
        );
      if (links.length > 0) {
        await db.delete(addresses).where(
          inArray(
            addresses.id,
            links.map((link) => link.addressId),
          ),
        );
      }
    }
    await db
      .delete(userIdentityAssociations)
      .where(inArray(userIdentityAssociations.userIdentityId, markerIdentities));
    if (customerIds.length > 0) {
      await db.delete(customers).where(inArray(customers.id, customerIds));
    }
    await db
      .delete(userIdentities)
      .where(like(userIdentities.cognitoSub, `${MARKER_COGNITO_SUB}%`));
    await db.delete(processedMessages).where(eq(processedMessages.eventId, MARKER_EVENT_ID));
    await db.delete(inventory).where(inArray(inventory.sku, MARKER_SKUS));
  };

  beforeAll(async () => {
    connection = createDatabase({
      host: requiredEnv('DB_HOST'),
      port: Number(requiredEnv('DB_PORT')),
      user: requiredEnv('DB_USER'),
      password: requiredEnv('DB_PASSWORD'),
      database: requiredEnv('DB_NAME'),
      poolSize: 10,
    }) as DrizzleDatabaseConnection;
    db = connection.db;
    const [inr] = await db.select().from(currencies).where(eq(currencies.code, 'INR'));
    currencyId = inr.id;
  });

  beforeEach(async () => {
    await cleanUp();
    ({ identityId: userIdentityId, customerId } = await insertCustomer());
  });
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
          ('orders','order_items','inventory','payments','outbox_events','processed_messages','user_identities','customers','user_identity_associations','system_users','addresses','address_associations','verification_challenges')`,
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
      user_identities: expect.any(Number),
      customers: expect.any(Number),
      user_identity_associations: expect.any(Number),
      system_users: expect.any(Number),
      addresses: expect.any(Number),
      address_associations: expect.any(Number),
      verification_challenges: expect.any(Number),
    });
    const expectedMinimum = {
      orders: 1,
      order_items: 2,
      inventory: 3,
      payments: 4,
      outbox_events: 5,
      processed_messages: 6,
      user_identities: 8,
      customers: 9,
      user_identity_associations: 10,
      system_users: 11,
      addresses: 12,
      address_associations: 13,
      verification_challenges: 20,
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
          .values({ ...by, userIdentityId, currencyId, totalAmount: 1 });
      });
      const rows = await db.select().from(orders).where(eq(orders.userIdentityId, userIdentityId));
      expect(rows).toHaveLength(1);
      expect(rows[0].status).toBe(ORDER_STATUS.PENDING);
    });

    it('rolls everything back when the work throws', async () => {
      await expect(
        connection.runInTransaction(async (transaction) => {
          await executorFor(db, transaction)
            .insert(orders)
            .values({ ...by, userIdentityId, currencyId, totalAmount: 1 });
          throw new Error('fail after insert');
        }),
      ).rejects.toThrow('fail after insert');
      const rows = await db.select().from(orders).where(eq(orders.userIdentityId, userIdentityId));
      expect(rows).toHaveLength(0);
    });
  });

  describe('constraints that protect reliability', () => {
    it('rejects the same (consumer, event) twice, which is the idempotency guard', async () => {
      const message = { consumer: CONSUMER.PAYMENT_WORKER, eventId: MARKER_EVENT_ID };
      await db.insert(processedMessages).values({ ...by, ...message });
      expect(await failureCode(db.insert(processedMessages).values({ ...by, ...message }))).toBe(
        'ER_DUP_ENTRY',
      );
    });

    it('allows the same event for a different consumer', async () => {
      await db
        .insert(processedMessages)
        .values({ ...by, consumer: CONSUMER.PAYMENT_WORKER, eventId: MARKER_EVENT_ID });
      await expect(
        db
          .insert(processedMessages)
          .values({ ...by, consumer: CONSUMER.INVENTORY_WORKER, eventId: MARKER_EVENT_ID }),
      ).resolves.toBeDefined();
    });

    it('rejects an order item for an order that does not exist', async () => {
      const code = await failureCode(
        db
          .insert(orderItems)
          .values({ ...by, orderId: 1, productId: 1, quantity: 1, unitPrice: 1 }),
      );
      expect(code).toBe('ER_NO_REFERENCED_ROW');
    });

    it('rejects a quantity of zero', async () => {
      const orderId = await insertOrder();
      const code = await failureCode(
        db.insert(orderItems).values({ ...by, orderId, productId: 1, quantity: 0, unitPrice: 1 }),
      );
      expect(code).toBe('ER_CHECK_CONSTRAINT_VIOLATED');
    });

    it('rejects a status that is not in the enum', async () => {
      const code = await failureCode(
        db.execute(
          sql`insert into orders (user_identity_id, status, total_amount, created_by, updated_by) values (${userIdentityId}, 'BOGUS', 1, ${ACTOR_ID}, ${ACTOR_ID})`,
        ),
      );
      expect(code).toBeDefined();
    });

    const stock = (sku: string, units: number) => ({
      ...by,
      sku,
      currencyId,
      name: 'Test item',
      quantity: units,
      available: units,
    });

    it('allows one live inventory row per SKU', async () => {
      await db.insert(inventory).values(stock(MARKER_SKUS[0], 1));
      expect(await failureCode(db.insert(inventory).values(stock(MARKER_SKUS[0], 1)))).toBe(
        'ER_DUP_ENTRY',
      );
    });

    it('lets a SKU be used again once its item is deleted', async () => {
      await db.insert(inventory).values(stock(MARKER_SKUS[0], 1));
      await db
        .update(inventory)
        .set({ deletedAt: new Date(), deletedBy: by.createdBy })
        .where(eq(inventory.sku, MARKER_SKUS[0]));
      await db.insert(inventory).values(stock(MARKER_SKUS[0], 2));
      const rows = await db.select().from(inventory).where(eq(inventory.sku, MARKER_SKUS[0]));
      expect(rows).toHaveLength(2);
    });

    it('keeps quantity equal to available plus reserved', async () => {
      const code = await failureCode(
        db.insert(inventory).values({ ...stock(MARKER_SKUS[2], 5), quantity: 6 }),
      );
      expect(code).toBe('ER_CHECK_CONSTRAINT_VIOLATED');
    });
  });

  describe('user identities', () => {
    const secondSub = `${MARKER_COGNITO_SUB}-2`;

    it('starts as pending confirmation, not deleted', async () => {
      const identityId = await insertIdentity({
        cognitoSub: secondSub,
        email: 'second@example.com',
      });
      const [row] = await db.select().from(userIdentities).where(eq(userIdentities.id, identityId));
      expect(row).toMatchObject({
        status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION,
        deletedAt: null,
      });
    });

    it('rejects a second identity for the same identity provider user', async () => {
      expect(await failureCode(insertIdentity({ email: 'other@example.com' }))).toBe(
        'ER_DUP_ENTRY',
      );
    });

    it('rejects a duplicate email, whatever its case', async () => {
      const code = await failureCode(
        insertIdentity({ cognitoSub: secondSub, email: MARKER_EMAIL.toUpperCase() }),
      );
      expect(code).toBe('ER_DUP_ENTRY');
    });

    it('rejects a duplicate phone number', async () => {
      await db
        .update(userIdentities)
        .set({ phoneNumber: MARKER_PHONE })
        .where(eq(userIdentities.cognitoSub, MARKER_COGNITO_SUB));
      const code = await failureCode(
        insertIdentity({ cognitoSub: secondSub, email: null, phoneNumber: MARKER_PHONE }),
      );
      expect(code).toBe('ER_DUP_ENTRY');
    });

    it('allows many identities with no phone number', async () => {
      await expect(
        insertIdentity({ cognitoSub: secondSub, email: 'second@example.com' }),
      ).resolves.toBeDefined();
    });

    it('rejects a live identity with neither email nor phone', async () => {
      const code = await failureCode(insertIdentity({ cognitoSub: secondSub, email: null }));
      expect(code).toBe('ER_CHECK_CONSTRAINT_VIOLATED');
    });

    it('keeps the data of a deleted identity, and frees its email and phone for a live one', async () => {
      await db
        .update(userIdentities)
        .set({
          phoneNumber: MARKER_PHONE,
          status: USER_IDENTITY_STATUS.DELETED,
          deletedAt: new Date(),
          deletedBy: ACTOR_ID,
        })
        .where(eq(userIdentities.cognitoSub, MARKER_COGNITO_SUB));
      await expect(
        insertIdentity({ cognitoSub: secondSub, email: MARKER_EMAIL, phoneNumber: MARKER_PHONE }),
      ).resolves.toBeDefined();
      const [deleted] = await db
        .select()
        .from(userIdentities)
        .where(eq(userIdentities.cognitoSub, MARKER_COGNITO_SUB));
      expect(deleted).toMatchObject({ email: MARKER_EMAIL, phoneNumber: MARKER_PHONE });
      expect(deleted.isLive).toBeNull();
    });

    it('still rejects the same email for two live identities', async () => {
      const code = await failureCode(insertIdentity({ cognitoSub: secondSub }));
      expect(code).toBe('ER_DUP_ENTRY');
    });
  });

  describe('customers and their identity', () => {
    it('starts active, not deleted, with no marketing consent', async () => {
      const [row] = await db.select().from(customers).where(eq(customers.id, customerId));
      expect(row).toMatchObject({
        status: CUSTOMER_STATUS.ACTIVE,
        marketingOptIn: false,
        deletedAt: null,
      });
    });

    it('links an identity to one customer of each user type only', async () => {
      const [association] = await db
        .select()
        .from(userIdentityAssociations)
        .where(eq(userIdentityAssociations.resourceId, customerId));
      const code = await failureCode(
        db.insert(userIdentityAssociations).values({
          ...by,
          userIdentityId: association.userIdentityId,
          resourceType: BEHAVIOUR_TYPE.CUSTOMER,
          resourceId: customerId + 1,
        }),
      );
      expect(code).toBe('ER_DUP_ENTRY');
    });

    it('does not let one customer belong to two identities', async () => {
      const otherIdentity = await insertIdentity({
        cognitoSub: `${MARKER_COGNITO_SUB}-2`,
        email: 'second@example.com',
      });
      const code = await failureCode(
        db.insert(userIdentityAssociations).values({
          ...by,
          userIdentityId: otherIdentity,
          resourceType: BEHAVIOUR_TYPE.CUSTOMER,
          resourceId: customerId,
        }),
      );
      expect(code).toBe('ER_DUP_ENTRY');
    });

    it('lets an identity be linked again once the old link is soft deleted', async () => {
      const newCustomer = await db.insert(customers).values({ ...by });
      const [association] = await db
        .select()
        .from(userIdentityAssociations)
        .where(eq(userIdentityAssociations.resourceId, customerId));
      const relink = () =>
        db.insert(userIdentityAssociations).values({
          ...by,
          userIdentityId: association.userIdentityId,
          resourceType: BEHAVIOUR_TYPE.CUSTOMER,
          resourceId: newCustomer[0].insertId,
        });
      expect(await failureCode(relink())).toBe('ER_DUP_ENTRY');
      await db
        .update(userIdentityAssociations)
        .set({ deletedAt: new Date(), deletedBy: ACTOR_ID })
        .where(eq(userIdentityAssociations.id, association.id));
      await expect(relink()).resolves.toBeDefined();
      await db.delete(customers).where(eq(customers.id, newCustomer[0].insertId));
    });

    it('rejects an association to an identity that does not exist', async () => {
      const code = await failureCode(
        db.insert(userIdentityAssociations).values({
          ...by,
          userIdentityId: 1,
          resourceType: BEHAVIOUR_TYPE.CUSTOMER,
          resourceId: customerId,
        }),
      );
      expect(code).toBe('ER_NO_REFERENCED_ROW');
    });

    it('keeps orders after the identity and customer are soft deleted', async () => {
      const orderId = await insertOrder();
      const deletedAt = new Date();
      await db
        .update(customers)
        .set({ status: CUSTOMER_STATUS.DELETED, deletedAt, deletedBy: ACTOR_ID })
        .where(eq(customers.id, customerId));
      await db
        .update(userIdentities)
        .set({ status: USER_IDENTITY_STATUS.DELETED, deletedAt, deletedBy: ACTOR_ID })
        .where(eq(userIdentities.id, userIdentityId));
      const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
      expect(order).toMatchObject({ userIdentityId, deletedAt: null });
    });

    it('takes an order from any identity, not only customers', async () => {
      const staffIdentity = await insertIdentity({
        cognitoSub: `${MARKER_COGNITO_SUB}-staff`,
        email: 'staff@example.com',
      });
      await expect(
        db
          .insert(orders)
          .values({ ...by, userIdentityId: staffIdentity, currencyId, totalAmount: 1 }),
      ).resolves.toBeDefined();
    });

    it('rejects an order for an identity that does not exist', async () => {
      const code = await failureCode(
        db.insert(orders).values({ ...by, userIdentityId: 1, currencyId, totalAmount: 1 }),
      );
      expect(code).toBe('ER_NO_REFERENCED_ROW');
    });
  });

  describe('soft delete of orders', () => {
    it('marks an order and its items deleted without removing them', async () => {
      const orderId = await insertOrder();
      await db
        .insert(orderItems)
        .values({ ...by, orderId, productId: 1, quantity: 1, unitPrice: 1 });
      const deletedAt = new Date();
      await db
        .update(orderItems)
        .set({ deletedAt, deletedBy: ACTOR_ID })
        .where(eq(orderItems.orderId, orderId));
      await db.update(orders).set({ deletedAt, deletedBy: ACTOR_ID }).where(eq(orders.id, orderId));
      const [order] = await db.select().from(orders).where(eq(orders.id, orderId));
      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      expect(order.deletedAt).not.toBeNull();
      expect(items).toHaveLength(1);
    });
  });

  describe('customer details and addresses', () => {
    const insertAddress = async (): Promise<number> => {
      const [result] = await db.insert(addresses).values({
        ...by,
        recipientName: 'Test Customer',
        line1: '1 Test Street',
        city: 'Testville',
        countryCode: 'US',
      });
      return result.insertId;
    };
    const link = (
      addressId: number,
      values: { isDefault?: boolean; addressType?: ADDRESS_TYPE } = {},
    ) =>
      db.insert(addressAssociations).values({
        ...by,
        resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER,
        resourceId: customerId,
        addressId,
        addressType: values.addressType ?? ADDRESS_TYPE.SHIPPING,
        isDefault: values.isDefault ?? false,
      });

    it('starts with notifications by email only and no marketing consent', async () => {
      const [row] = await db.select().from(customers).where(eq(customers.id, customerId));
      expect(row).toMatchObject({
        marketingOptIn: false,
        notifyByEmail: true,
        notifyBySms: false,
      });
    });

    it('lets a customer have many addresses, mapped as shipping or billing', async () => {
      await link(await insertAddress());
      await link(await insertAddress(), { addressType: ADDRESS_TYPE.BILLING });
      const rows = await db
        .select()
        .from(addressAssociations)
        .where(eq(addressAssociations.resourceId, customerId));
      expect(rows).toHaveLength(2);
    });

    it('allows one default address per type, among live links only', async () => {
      const first = await insertAddress();
      const second = await insertAddress();
      await link(first, { isDefault: true });
      expect(await failureCode(link(second, { isDefault: true }))).toBe('ER_DUP_ENTRY');
      await expect(
        link(second, { isDefault: true, addressType: ADDRESS_TYPE.BILLING }),
      ).resolves.toBeDefined();
      await db
        .update(addressAssociations)
        .set({ deletedAt: new Date(), deletedBy: ACTOR_ID })
        .where(
          and(
            eq(addressAssociations.resourceId, customerId),
            eq(addressAssociations.addressId, first),
          ),
        );
      await expect(link(second, { isDefault: true })).resolves.toBeDefined();
    });

    it('only takes resource types that may own an address', async () => {
      const addressId = await insertAddress();
      const code = await failureCode(
        db.execute(
          sql`insert into address_associations (address_id, resource_type, resource_id, address_type, created_by, updated_by)
              values (${addressId}, 'SYSTEM', ${customerId}, 'SHIPPING', ${ACTOR_ID}, ${ACTOR_ID})`,
        ),
      );
      expect(code).toBeDefined();
    });

    it('rejects mapping the same address twice as the same type', async () => {
      const addressId = await insertAddress();
      await link(addressId);
      expect(await failureCode(link(addressId))).toBe('ER_DUP_ENTRY');
    });

    it('rejects a link to an address that does not exist', async () => {
      expect(await failureCode(link(1))).toBe('ER_NO_REFERENCED_ROW');
    });
  });

  describe('verification challenges', () => {
    const challenge = (overrides: Partial<typeof verificationChallenges.$inferInsert> = {}) => ({
      ...by,
      resourceType: VERIFICATION_RESOURCE_TYPE.USER_IDENTITY,
      resourceId: userIdentityId,
      purpose: VERIFICATION_PURPOSE.EMAIL_CONFIRMATION,
      channel: NOTIFICATION_CHANNEL.EMAIL,
      codeHash: 'a'.repeat(64),
      maxAttempts: 5,
      lastSentAt: new Date(),
      expiresAt: new Date(Date.now() + 600_000),
      ...overrides,
    });

    afterEach(async () => {
      await db
        .delete(verificationChallenges)
        .where(eq(verificationChallenges.resourceId, userIdentityId));
    });

    it('allows only one pending challenge for a resource and purpose', async () => {
      await db.insert(verificationChallenges).values(challenge());
      expect(await failureCode(db.insert(verificationChallenges).values(challenge()))).toBe(
        'ER_DUP_ENTRY',
      );
    });

    it('allows a new pending challenge once the old one is no longer pending', async () => {
      const [first] = await db.insert(verificationChallenges).values(challenge());
      await db
        .update(verificationChallenges)
        .set({ status: VERIFICATION_STATUS.SUPERSEDED })
        .where(eq(verificationChallenges.id, first.insertId));
      await db.insert(verificationChallenges).values(challenge());
      const rows = await db
        .select()
        .from(verificationChallenges)
        .where(eq(verificationChallenges.resourceId, userIdentityId));
      expect(rows).toHaveLength(2);
    });

    it('starts pending, with no guesses and not used', async () => {
      const [result] = await db.insert(verificationChallenges).values(challenge());
      const [row] = await db
        .select()
        .from(verificationChallenges)
        .where(eq(verificationChallenges.id, result.insertId));
      expect(row).toMatchObject({
        status: VERIFICATION_STATUS.PENDING,
        attempts: 0,
        sendCount: 1,
        consumedAt: null,
      });
    });

    it('rejects a status outside the enum', async () => {
      expect(
        await failureCode(
          db
            .insert(verificationChallenges)
            .values(challenge({ status: 'MAYBE' as VERIFICATION_STATUS })),
        ),
      ).toBeDefined();
    });

    it('counts wrong guesses in the database, so two at once are both counted', async () => {
      const [result] = await db.insert(verificationChallenges).values(challenge());
      const dao = connection.dao.verificationChallenges;
      const counts = await Promise.all([
        dao.updateAttempts(result.insertId, by.createdBy),
        dao.updateAttempts(result.insertId, by.createdBy),
      ]);
      expect([...counts].sort()).toEqual([1, 2]);
      const [row] = await db
        .select()
        .from(verificationChallenges)
        .where(eq(verificationChallenges.id, result.insertId));
      expect(row.attempts).toBe(2);
    });

    it('changes only a pending challenge through the DAO', async () => {
      const [result] = await db.insert(verificationChallenges).values(challenge());
      const dao = connection.dao.verificationChallenges;
      const actor = by.createdBy;
      expect(
        await dao.update(result.insertId, { status: VERIFICATION_STATUS.VERIFIED }, actor),
      ).toBe(true);
      expect(await dao.update(result.insertId, { status: VERIFICATION_STATUS.LOCKED }, actor)).toBe(
        false,
      );
    });

    it('finds the newest challenge whatever its state', async () => {
      const dao = connection.dao.verificationChallenges;
      const [first] = await db.insert(verificationChallenges).values(challenge());
      await db
        .update(verificationChallenges)
        .set({ status: VERIFICATION_STATUS.SUPERSEDED })
        .where(eq(verificationChallenges.id, first.insertId));
      const [second] = await db.insert(verificationChallenges).values(challenge());
      const latest = await dao.getLatest(
        VERIFICATION_RESOURCE_TYPE.USER_IDENTITY,
        userIdentityId,
        VERIFICATION_PURPOSE.EMAIL_CONFIRMATION,
      );
      expect(latest?.id).toBe(second.insertId);
    });
  });

  describe('archiving instead of deleting', () => {
    it('lets the operational logs be archived, and an archived message still blocks a duplicate', async () => {
      const message = { ...by, consumer: CONSUMER.PAYMENT_WORKER, eventId: MARKER_EVENT_ID };
      await db.insert(processedMessages).values(message);
      await db
        .update(processedMessages)
        .set({ archivedAt: new Date() })
        .where(eq(processedMessages.eventId, MARKER_EVENT_ID));
      expect(await failureCode(db.insert(processedMessages).values(message))).toBe('ER_DUP_ENTRY');
    });
  });

  describe('audit columns and system users', () => {
    const auditColumnNames = [
      'id',
      'created_at',
      'created_by',
      'updated_at',
      'updated_by',
      'deleted_at',
      'deleted_by',
    ];

    it('gives every table the same id, created, updated and deleted columns', async () => {
      const [rows] = await db.execute(
        sql`select table_name, column_name from information_schema.columns
            where table_schema = database() and table_name not like 'DATABASECHANGELOG%'`,
      );
      const columnsByTable = new Map<string, string[]>();
      for (const row of rows as unknown as { TABLE_NAME: string; COLUMN_NAME: string }[]) {
        columnsByTable.set(row.TABLE_NAME, [
          ...(columnsByTable.get(row.TABLE_NAME) ?? []),
          row.COLUMN_NAME,
        ]);
      }
      expect(columnsByTable.size).toBeGreaterThanOrEqual(11);
      for (const [table, columns] of columnsByTable) {
        expect({
          table,
          missing: auditColumnNames.filter((name) => !columns.includes(name)),
        }).toEqual({ table, missing: [] });
      }
    });

    it('has one system user per part of the system, each with its own identity', async () => {
      const users = await db.select().from(systemUsers);
      expect(users.map((user) => user.component).sort()).toEqual(
        Object.values(SYSTEM_COMPONENT).sort(),
      );
      const associations = await db
        .select()
        .from(userIdentityAssociations)
        .where(eq(userIdentityAssociations.resourceType, BEHAVIOUR_TYPE.SYSTEM));
      expect(associations.map((row) => row.resourceId).sort()).toEqual(
        users.map((user) => user.id).sort(),
      );
      const identities = await db
        .select()
        .from(userIdentities)
        .where(
          inArray(
            userIdentities.id,
            associations.map((row) => row.userIdentityId),
          ),
        );
      expect(identities).toHaveLength(users.length);
      for (const identity of identities) {
        expect(identity).toMatchObject({
          cognitoSub: null,
          email: null,
          status: USER_IDENTITY_STATUS.ACTIVE,
          deletedAt: null,
        });
      }
    });

    it('creates the MIGRATION identity by itself and every other system identity by it', async () => {
      const [migration] = await db
        .select()
        .from(userIdentities)
        .where(eq(userIdentities.id, ACTOR_ID));
      expect(migration).toMatchObject({ createdBy: ACTOR_ID, updatedBy: ACTOR_ID });
      const others = await db
        .select()
        .from(userIdentities)
        .where(inArray(userIdentities.id, [ACTOR_ID + 1, ACTOR_ID + 5]));
      expect(others.map((row) => row.createdBy)).toEqual([ACTOR_ID, ACTOR_ID]);
    });

    it('records who created and updated a row, and when', async () => {
      const [order] = await db
        .select()
        .from(orders)
        .where(eq(orders.userIdentityId, userIdentityId));
      expect(order ?? (await insertOrder())).toBeDefined();
      const [row] = await db.select().from(orders).where(eq(orders.userIdentityId, userIdentityId));
      expect(row).toMatchObject({ createdBy: ACTOR_ID, updatedBy: ACTOR_ID, deletedBy: null });
      expect(row.createdAt).toBeInstanceOf(Date);
    });

    it('rejects a row that does not say who created it', async () => {
      const code = await failureCode(
        db.execute(sql`insert into customers (status) values ('ACTIVE')`),
      );
      expect(code).toBe('ER_NO_DEFAULT_FOR_FIELD');
    });

    it('rejects a creator that is not an identity', async () => {
      const code = await failureCode(
        db.insert(customers).values({ createdBy: 1, updatedBy: ACTOR_ID }),
      );
      expect(code).toBe('ER_NO_REFERENCED_ROW');
    });

    it('keeps the DELETED status and the deletion time together, on identities and customers', async () => {
      const deletedWithoutTime = await failureCode(
        db
          .update(customers)
          .set({ status: CUSTOMER_STATUS.DELETED })
          .where(eq(customers.id, customerId)),
      );
      const timeWithoutStatus = await failureCode(
        db
          .update(userIdentities)
          .set({ deletedAt: new Date(), deletedBy: ACTOR_ID })
          .where(eq(userIdentities.id, userIdentityId)),
      );
      const identityDeletedWithoutTime = await failureCode(
        db
          .update(userIdentities)
          .set({ status: USER_IDENTITY_STATUS.DELETED })
          .where(eq(userIdentities.id, userIdentityId)),
      );
      expect([deletedWithoutTime, timeWithoutStatus, identityDeletedWithoutTime]).toEqual([
        'ER_CHECK_CONSTRAINT_VIOLATED',
        'ER_CHECK_CONSTRAINT_VIOLATED',
        'ER_CHECK_CONSTRAINT_VIOLATED',
      ]);
    });

    it('rejects a deletion time without who deleted it, and the other way round', async () => {
      const noWho = await failureCode(
        db.update(customers).set({ deletedAt: new Date() }).where(eq(customers.id, customerId)),
      );
      const noWhen = await failureCode(
        db.update(customers).set({ deletedBy: ACTOR_ID }).where(eq(customers.id, customerId)),
      );
      expect([noWho, noWhen]).toEqual([
        'ER_CHECK_CONSTRAINT_VIOLATED',
        'ER_CHECK_CONSTRAINT_VIOLATED',
      ]);
    });
  });

  describe('inventory reservation under concurrency', () => {
    const reserveOne = async (sku: string): Promise<boolean> => {
      const [result] = await db
        .update(inventory)
        .set({
          available: sql`${inventory.available} - 1`,
          reserved: sql`${inventory.reserved} + 1`,
        })
        .where(and(eq(inventory.sku, sku), gte(inventory.available, 1)));
      return result.affectedRows === 1;
    };

    it('lets exactly one of many buyers take the last item', async () => {
      const sku = MARKER_SKUS[1];
      await db
        .insert(inventory)
        .values({ ...by, sku, currencyId, name: 'Last one', quantity: 1, available: 1 });
      const outcomes = await Promise.all(Array.from({ length: 20 }, () => reserveOne(sku)));
      expect(outcomes.filter(Boolean)).toHaveLength(1);
      const [row] = await db.select().from(inventory).where(eq(inventory.sku, sku));
      expect(row).toMatchObject({ available: 0, reserved: 1 });
    });

    it('never reserves more than the stock, whatever the demand', async () => {
      const sku = MARKER_SKUS[2];
      await db
        .insert(inventory)
        .values({ ...by, sku, currencyId, name: 'Five', quantity: 5, available: 5 });
      const outcomes = await Promise.all(Array.from({ length: 30 }, () => reserveOne(sku)));
      expect(outcomes.filter(Boolean)).toHaveLength(5);
      const [row] = await db.select().from(inventory).where(eq(inventory.sku, sku));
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
