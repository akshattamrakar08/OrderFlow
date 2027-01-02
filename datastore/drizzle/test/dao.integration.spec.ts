import { inArray, like } from 'drizzle-orm';
import {
  ADDRESS_RESOURCE_TYPE,
  ADDRESS_TYPE,
  BEHAVIOUR_TYPE,
  CURRENCY_CODE,
  CUSTOMER_STATUS,
  INTEGRATION_PROVIDER,
  INTEGRATION_TYPE,
  SYSTEM_COMPONENT,
  USER_IDENTITY_STATUS,
} from '../../enums/database.enum';
import { ERROR_CODE } from '@utility/errors';
import { DatabaseError } from '../../errors/database.error';
import { createDatabase, DrizzleDatabaseConnection } from '../client';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { addressAssociations } from '../schema/address-associations.schema';
import { addresses } from '../schema/addresses.schema';
import { customers } from '../schema/customers.schema';
import { integrationUserMappings } from '../schema/integration-user-mappings.schema';
import { inventory } from '../schema/inventory.schema';
import { userIdentities } from '../schema/user-identities.schema';
import { userIdentityAssociations } from '../schema/user-identity-associations.schema';

const ACTOR_ID = 80_000_000_000_000;
const by = { createdBy: ACTOR_ID, updatedBy: ACTOR_ID };
const SUB = 'dao-test-sub';
const SKU_PREFIX = 'dao-test-sku';

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is not set. Run with: yarn test:integration (it loads .env)`);
  }
  return value;
}

describe('DAOs (integration)', () => {
  let connection: DrizzleDatabaseConnection;
  let dao: DrizzleDatabaseConnection['dao'];
  const logger: { [K in keyof DatabaseLogger]: jest.Mock } = {
    debug: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const created = {
    identities: [] as number[],
    customers: [] as number[],
    associations: [] as number[],
    addresses: [] as number[],
    addressLinks: [] as number[],
  };

  const newIdentity = async (
    suffix: string,
    extra: { email?: string; phoneNumber?: string } = {},
  ) => {
    const row = await dao.userIdentities.add({
      ...by,
      cognitoSub: `${SUB}-${suffix}`,
      email: extra.email ?? `${SUB}-${suffix}@example.com`,
      phoneNumber: extra.phoneNumber,
    });
    created.identities.push(row.id);
    return row;
  };
  const newAddress = async () => {
    const row = await dao.addresses.add({
      ...by,
      recipientName: 'Test Customer',
      line1: '1 Test Street',
      city: 'Testville',
      countryCode: 'US',
    });
    created.addresses.push(row.id);
    return row;
  };

  beforeAll(() => {
    connection = createDatabase({
      host: requiredEnv('DB_HOST'),
      port: Number(requiredEnv('DB_PORT')),
      user: requiredEnv('DB_USER'),
      password: requiredEnv('DB_PASSWORD'),
      database: requiredEnv('DB_NAME'),
      poolSize: 5,
      logger,
    }) as DrizzleDatabaseConnection;
    dao = connection.dao;
  });

  afterEach(async () => {
    const { db } = connection;
    await db.delete(inventory).where(like(inventory.sku, `${SKU_PREFIX}-%`));
    if (created.addressLinks.length) {
      await db
        .delete(addressAssociations)
        .where(inArray(addressAssociations.id, created.addressLinks));
    }
    if (created.addresses.length) {
      await db.delete(addresses).where(inArray(addresses.id, created.addresses));
    }
    if (created.associations.length) {
      await db
        .delete(userIdentityAssociations)
        .where(inArray(userIdentityAssociations.id, created.associations));
    }
    if (created.customers.length) {
      await db.delete(customers).where(inArray(customers.id, created.customers));
    }
    if (created.identities.length) {
      await db
        .delete(integrationUserMappings)
        .where(inArray(integrationUserMappings.userIdentityId, created.identities));
      await db.delete(userIdentities).where(inArray(userIdentities.id, created.identities));
    }
    Object.values(created).forEach((ids) => (ids.length = 0));
  });

  beforeEach(() => jest.clearAllMocks());

  afterAll(() => connection.close());

  describe('errors and logging', () => {
    it('throws a DatabaseError with an enum code for a duplicate, and warns without any values', async () => {
      const first = await newIdentity('dup');
      const failure = await dao.userIdentities
        .add({ ...by, cognitoSub: first.cognitoSub, email: `${SUB}-dup-other@example.com` })
        .catch((error: unknown) => error);
      expect(failure).toBeInstanceOf(DatabaseError);
      expect(failure).toMatchObject({
        code: ERROR_CODE.DATABASE_DUPLICATE_ENTRY,
        operation: 'user_identities.add',
        driverCode: 'ER_DUP_ENTRY',
      });
      expect(logger.warn).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(logger.warn.mock.calls)).not.toContain('example.com');
    });

    it('maps a missing parent row to REFERENCED_ROW_MISSING', async () => {
      await expect(
        dao.addressAssociations.add({
          ...by,
          addressId: 1,
          resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER,
          resourceId: 1,
          addressType: ADDRESS_TYPE.SHIPPING,
        }),
      ).rejects.toMatchObject({ code: ERROR_CODE.DATABASE_REFERENCED_ROW_MISSING });
    });

    it('maps a missing actor to REFERENCED_ROW_MISSING and a bad value to INVALID_VALUE', async () => {
      await expect(dao.customers.add({ createdBy: 1, updatedBy: ACTOR_ID })).rejects.toMatchObject({
        code: ERROR_CODE.DATABASE_REFERENCED_ROW_MISSING,
      });
      await expect(
        dao.addresses.add({
          ...by,
          recipientName: 'x',
          line1: 'x',
          city: 'x',
          countryCode: 'USA',
        }),
      ).rejects.toMatchObject({ code: ERROR_CODE.DATABASE_INVALID_VALUE });
    });

    it('logs each successful operation at debug level with its name, ids and duration', async () => {
      const row = await newIdentity('log');
      await dao.userIdentities.getById(row.id);
      await dao.userIdentities.getByEmail(`${SUB}-log@example.com`);
      const calls = logger.debug.mock.calls.map(([context]) => context);
      expect(calls).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            operation: 'user_identities.add',
            durationMs: expect.any(Number),
          }),
          expect.objectContaining({ operation: 'user_identities.getById', id: row.id }),
          expect.objectContaining({ operation: 'user_identities.getByEmail', lookup: 'email' }),
        ]),
      );
      expect(JSON.stringify(calls)).not.toContain('example.com');
      expect(logger.warn).not.toHaveBeenCalled();
      expect(logger.error).not.toHaveBeenCalled();
    });
  });

  describe('user identities', () => {
    it('inserts a row and finds it by id, cognito sub, email and phone number', async () => {
      const row = await newIdentity('a', { phoneNumber: '+15550001001' });
      expect(row).toMatchObject({
        status: USER_IDENTITY_STATUS.PENDING_CONFIRMATION,
        createdBy: ACTOR_ID,
      });
      expect(await dao.userIdentities.getById(row.id)).toMatchObject({ id: row.id });
      expect(await dao.userIdentities.getByCognitoSub(`${SUB}-a`)).toMatchObject({ id: row.id });
      expect(await dao.userIdentities.getByEmail(`${SUB}-a@example.com`)).toMatchObject({
        id: row.id,
      });
      expect(await dao.userIdentities.getByPhoneNumber('+15550001001')).toMatchObject({
        id: row.id,
      });
    });

    it('returns undefined when nothing matches', async () => {
      expect(await dao.userIdentities.getById(1)).toBeUndefined();
      expect(await dao.userIdentities.getByEmail('nobody@example.com')).toBeUndefined();
    });

    it('updates the given columns and records who updated', async () => {
      const row = await newIdentity('b');
      const updated = await dao.userIdentities.update(
        row.id,
        { fullName: 'New Name', status: USER_IDENTITY_STATUS.ACTIVE },
        ACTOR_ID + 1,
      );
      expect(updated).toMatchObject({
        fullName: 'New Name',
        status: USER_IDENTITY_STATUS.ACTIVE,
        updatedBy: ACTOR_ID + 1,
        createdBy: ACTOR_ID,
      });
    });

    it('soft deletes once, hides the row from reads and keeps its data', async () => {
      const row = await newIdentity('c');
      expect(await dao.userIdentities.delete(row.id, ACTOR_ID)).toBe(true);
      expect(await dao.userIdentities.delete(row.id, ACTOR_ID)).toBe(false);
      expect(await dao.userIdentities.getById(row.id)).toBeUndefined();
      expect(await dao.userIdentities.getByEmail(`${SUB}-c@example.com`)).toBeUndefined();
      expect(await dao.userIdentities.update(row.id, { fullName: 'x' }, ACTOR_ID)).toBeUndefined();
      const [kept] = await connection.db
        .select()
        .from(userIdentities)
        .where(inArray(userIdentities.id, [row.id]));
      expect(kept).toMatchObject({
        email: `${SUB}-c@example.com`,
        status: USER_IDENTITY_STATUS.DELETED,
        deletedBy: ACTOR_ID,
      });
    });

    it('lets a new identity reuse the email of a deleted one', async () => {
      const first = await newIdentity('d', { email: `${SUB}-reuse@example.com` });
      await dao.userIdentities.delete(first.id, ACTOR_ID);
      const second = await newIdentity('e', { email: `${SUB}-reuse@example.com` });
      expect(await dao.userIdentities.getByEmail(`${SUB}-reuse@example.com`)).toMatchObject({
        id: second.id,
      });
    });

    it('rolls back an insert when the transaction fails, and keeps it when it commits', async () => {
      await expect(
        connection.runInTransaction(async (transaction) => {
          await dao.userIdentities.add(
            { ...by, cognitoSub: `${SUB}-tx1`, email: `${SUB}-tx1@example.com` },
            transaction,
          );
          throw new Error('fail after insert');
        }),
      ).rejects.toThrow('fail after insert');
      expect(await dao.userIdentities.getByCognitoSub(`${SUB}-tx1`)).toBeUndefined();

      const committed = await connection.runInTransaction((transaction) =>
        dao.userIdentities.add(
          { ...by, cognitoSub: `${SUB}-tx2`, email: `${SUB}-tx2@example.com` },
          transaction,
        ),
      );
      created.identities.push(committed.id);
      expect(await dao.userIdentities.getByCognitoSub(`${SUB}-tx2`)).toMatchObject({
        id: committed.id,
      });
    });
  });

  describe('customers and their link to an identity', () => {
    it('inserts, updates and soft deletes a customer', async () => {
      const customer = await dao.customers.add({ ...by });
      created.customers.push(customer.id);
      expect(customer).toMatchObject({
        status: CUSTOMER_STATUS.ACTIVE,
        marketingOptIn: false,
        notifyByEmail: true,
      });
      const updated = await dao.customers.update(customer.id, { marketingOptIn: true }, ACTOR_ID);
      expect(updated).toMatchObject({ marketingOptIn: true });
      expect(await dao.customers.delete(customer.id, ACTOR_ID)).toBe(true);
      expect(await dao.customers.getById(customer.id)).toBeUndefined();
      const [kept] = await connection.db
        .select()
        .from(customers)
        .where(inArray(customers.id, [customer.id]));
      expect(kept).toMatchObject({ status: CUSTOMER_STATUS.DELETED, deletedBy: ACTOR_ID });
    });

    it('finds the link from either side, and not once it is soft deleted', async () => {
      const identity = await newIdentity('f');
      const customer = await dao.customers.add({ ...by });
      created.customers.push(customer.id);
      const link = await dao.userIdentityAssociations.add({
        ...by,
        userIdentityId: identity.id,
        resourceType: BEHAVIOUR_TYPE.CUSTOMER,
        resourceId: customer.id,
      });
      created.associations.push(link.id);
      expect(
        await dao.userIdentityAssociations.getByIdentityAndType(
          identity.id,
          BEHAVIOUR_TYPE.CUSTOMER,
        ),
      ).toMatchObject({ resourceId: customer.id });
      expect(
        await dao.userIdentityAssociations.getByResource(BEHAVIOUR_TYPE.CUSTOMER, customer.id),
      ).toMatchObject({ userIdentityId: identity.id });
      await dao.userIdentityAssociations.delete(link.id, ACTOR_ID);
      expect(
        await dao.userIdentityAssociations.getByIdentityAndType(
          identity.id,
          BEHAVIOUR_TYPE.CUSTOMER,
        ),
      ).toBeUndefined();
    });
  });

  describe('system users', () => {
    it('finds the user for each part of the system', async () => {
      const api = await dao.systemUsers.getByComponent(SYSTEM_COMPONENT.API);
      expect(api).toMatchObject({ component: SYSTEM_COMPONENT.API });
      expect(await dao.systemUsers.getAll()).toHaveLength(Object.values(SYSTEM_COMPONENT).length);
    });
  });

  describe('addresses and their links', () => {
    it('inserts, finds many by id and hides soft-deleted ones', async () => {
      const first = await newAddress();
      const second = await newAddress();
      expect(await dao.addresses.getByIds([])).toEqual([]);
      expect(
        (await dao.addresses.getByIds([first.id, second.id])).map((row) => row.id).sort(),
      ).toEqual([first.id, second.id].sort());
      await dao.addresses.delete(first.id, ACTOR_ID);
      expect((await dao.addresses.getByIds([first.id, second.id])).map((row) => row.id)).toEqual([
        second.id,
      ]);
      expect(await dao.addresses.update(second.id, { city: 'Newtown' }, ACTOR_ID)).toMatchObject({
        city: 'Newtown',
      });
    });

    it('lists the live links of a resource, and moves the default with clearDefault', async () => {
      const customer = await dao.customers.add({ ...by });
      created.customers.push(customer.id);
      const first = await newAddress();
      const second = await newAddress();
      const link = (addressId: number, isDefault: boolean) =>
        dao.addressAssociations.add({
          ...by,
          addressId,
          resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER,
          resourceId: customer.id,
          addressType: ADDRESS_TYPE.SHIPPING,
          isDefault,
        });
      const firstLink = await link(first.id, true);
      created.addressLinks.push(firstLink.id);

      await dao.addressAssociations.updateDefaultOff(
        ADDRESS_RESOURCE_TYPE.CUSTOMER,
        customer.id,
        ADDRESS_TYPE.SHIPPING,
        ACTOR_ID,
      );
      const secondLink = await link(second.id, true);
      created.addressLinks.push(secondLink.id);

      const links = await dao.addressAssociations.getByResource(
        ADDRESS_RESOURCE_TYPE.CUSTOMER,
        customer.id,
      );
      expect(links.map((row) => [row.id, row.isDefault]).sort()).toEqual(
        [
          [firstLink.id, false],
          [secondLink.id, true],
        ].sort(),
      );
      await dao.addressAssociations.delete(firstLink.id, ACTOR_ID);
      expect(await dao.addressAssociations.getById(firstLink.id)).toBeUndefined();
      expect(
        await dao.addressAssociations.update(
          secondLink.id,
          { addressType: ADDRESS_TYPE.BILLING },
          ACTOR_ID,
        ),
      ).toMatchObject({ addressType: ADDRESS_TYPE.BILLING });
    });
  });

  describe('inventory optimistic lock', () => {
    const newItem = async (suffix: string, units: number) =>
      dao.inventory.add({
        ...by,
        currencyId: (await dao.currencies.getByCode(CURRENCY_CODE.INR))!.id,
        sku: `${SKU_PREFIX}-${suffix}`,
        name: 'Test item',
        quantity: units,
        available: units,
      });

    it('starts at version 0 and adds 1 with every write', async () => {
      const item = await newItem('bump', 5);
      expect(item.version).toBe(0);
      const renamed = await dao.inventory.update(item.id, { name: 'Renamed' }, ACTOR_ID);
      expect(renamed?.version).toBe(1);
      await dao.inventory.updateQuantity(item.id, 8, ACTOR_ID);
      expect((await dao.inventory.getById(item.id))?.version).toBe(2);
    });

    it('reserves stock only while enough is available', async () => {
      const item = await newItem('reserve', 5);
      expect(await dao.inventory.reserveAvailable(item.id, 2, ACTOR_ID)).toBe(true);
      expect(await dao.inventory.reserveAvailable(item.id, 4, ACTOR_ID)).toBe(false);
      expect(await dao.inventory.getById(item.id)).toMatchObject({
        quantity: 5,
        available: 3,
        reserved: 2,
        version: 1,
      });
    });

    it('lets exactly as many concurrent reservations win as there are units', async () => {
      const item = await newItem('race', 3);
      const results = await Promise.all(
        Array.from({ length: 8 }, () => dao.inventory.reserveAvailable(item.id, 1, ACTOR_ID)),
      );
      expect(results.filter(Boolean)).toHaveLength(3);
      expect(await dao.inventory.getById(item.id)).toMatchObject({ available: 0, reserved: 3 });
    });

    it('releases reserved stock and sells it', async () => {
      const item = await newItem('flow', 4);
      await dao.inventory.reserveAvailable(item.id, 3, ACTOR_ID);
      expect(await dao.inventory.release(item.id, 1, ACTOR_ID)).toBe(true);
      expect(await dao.inventory.sell(item.id, 2, ACTOR_ID)).toBe(true);
      expect(await dao.inventory.getById(item.id)).toMatchObject({
        quantity: 2,
        available: 2,
        reserved: 0,
      });
      expect(await dao.inventory.release(item.id, 1, ACTOR_ID)).toBe(false);
      expect(await dao.inventory.sell(item.id, 1, ACTOR_ID)).toBe(false);
    });
  });

  describe('integration user mappings', () => {
    it('forgets a link so the same user can be linked again to a new customer', async () => {
      const user = await newIdentity('mapping');
      const stripe = await dao.integrations.getByProvider(
        INTEGRATION_TYPE.PAYMENT,
        INTEGRATION_PROVIDER.STRIPE,
      );
      const link = (providerRef: string) =>
        dao.integrationUserMappings.add({
          userIdentityId: user.id,
          integrationId: stripe!.id,
          providerRef,
          createdBy: ACTOR_ID,
          updatedBy: ACTOR_ID,
        });
      const first = await link('cus_first');
      await expect(link('cus_again')).rejects.toBeInstanceOf(DatabaseError);
      expect(await dao.integrationUserMappings.delete(first.id, ACTOR_ID)).toBe(true);
      expect(await dao.integrationUserMappings.delete(first.id, ACTOR_ID)).toBe(false);
      expect(await dao.integrationUserMappings.getByUser(user.id, stripe!.id)).toBeUndefined();
      await link('cus_second');
      expect((await dao.integrationUserMappings.getByUser(user.id, stripe!.id))?.providerRef).toBe(
        'cus_second',
      );
    });
  });

  describe('integrations', () => {
    it('has Stripe seeded as the payment provider, with its settings and secret names', async () => {
      const stripe = await dao.integrations.getByProvider(
        INTEGRATION_TYPE.PAYMENT,
        INTEGRATION_PROVIDER.STRIPE,
      );
      expect(stripe).toMatchObject({ name: 'Stripe', provider: INTEGRATION_PROVIDER.STRIPE });
      expect(stripe?.config).toMatchObject({ webhookToleranceSeconds: 300 });
      expect(stripe?.secretEnvVars).toEqual({
        secretKey: 'STRIPE_SECRET_KEY',
        publishableKey: 'STRIPE_PUBLISHABLE_KEY',
        webhookSecret: 'STRIPE_WEBHOOK_SECRET',
      });
    });
  });

  describe('currencies', () => {
    it('has the rupee seeded as the one supported currency', async () => {
      const inr = await dao.currencies.getByCode(CURRENCY_CODE.INR);
      expect(inr).toMatchObject({
        code: 'INR',
        numericCode: 356,
        minorUnitDigits: 2,
        isSupported: 1,
      });
      expect(await dao.currencies.getById(inr!.id)).toMatchObject({ code: 'INR' });
    });

    it('maps the system currency to the code Stripe uses, and back', async () => {
      const stripe = await dao.integrations.getByProvider(
        INTEGRATION_TYPE.PAYMENT,
        INTEGRATION_PROVIDER.STRIPE,
      );
      const inr = await dao.currencies.getByCode(CURRENCY_CODE.INR);
      const forward = await dao.integrationCurrencies.getByCurrency(stripe!.id, inr!.id);
      expect(forward?.providerCode).toBe('inr');
      const back = await dao.integrationCurrencies.getByProviderCode(stripe!.id, 'inr');
      expect(back?.currencyId).toBe(inr!.id);
      expect(await dao.integrationCurrencies.getByProviderCode(stripe!.id, 'usd')).toBeUndefined();
    });
  });
});
