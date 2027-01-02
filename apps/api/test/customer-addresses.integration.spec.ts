// Runs the address service against the real local MySQL. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';
process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, inArray, sql } from 'drizzle-orm';
import type { DatabaseConnection } from '@datastore';
import { ADDRESS_RESOURCE_TYPE, ADDRESS_TYPE, BEHAVIOUR_TYPE, SYSTEM_COMPONENT } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { addressAssociations } from '../../../datastore/drizzle/schema/address-associations.schema';
import { addresses } from '../../../datastore/drizzle/schema/addresses.schema';
import { customers } from '../../../datastore/drizzle/schema/customers.schema';
import { AddressesService } from '../src/addresses/addresses.service';
import type { AddAddressRequestDto } from '../src/addresses/dto/add-address.request.dto';
import type { AddressOwner } from '../src/addresses/interfaces/addresses.interface';
import { AppModule } from '../src/app.module';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';

function newAddress(over: Partial<AddAddressRequestDto> = {}): AddAddressRequestDto {
  return {
    recipientName: 'Ada King',
    line1: '1 Market Street',
    city: 'San Francisco',
    countryCode: 'us',
    addressType: ADDRESS_TYPE.SHIPPING,
    ...over,
  };
}

describe('customer addresses (integration: real MySQL)', () => {
  let app: INestApplication;
  let connection: DrizzleDatabaseConnection;
  let database: DatabaseConnection;
  let service: AddressesService;
  let owner: AddressOwner;
  let other: AddressOwner;
  const customerIds: number[] = [];

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
    service = new AddressesService(database);

    const apiUser = await database.dao.systemUsers.getByComponent(SYSTEM_COMPONENT.API);
    const link = await database.dao.userIdentityAssociations.getByResource(
      BEHAVIOUR_TYPE.SYSTEM,
      apiUser!.id,
    );
    const actorId = link!.userIdentityId;
    for (const target of ['owner', 'other']) {
      const customer = await database.dao.customers.add({ createdBy: actorId, updatedBy: actorId });
      customerIds.push(customer.id);
      const value = {
        resourceType: ADDRESS_RESOURCE_TYPE.CUSTOMER,
        resourceId: customer.id,
        actorId,
      };
      if (target === 'owner') owner = value;
      else other = value;
    }
  });

  afterAll(async () => {
    try {
      const links = await connection.db
        .select()
        .from(addressAssociations)
        .where(inArray(addressAssociations.resourceId, customerIds));
      const addressIds = links.map((link) => link.addressId);
      await connection.db.transaction(async (transaction) => {
        await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 0`);
        await transaction
          .delete(addressAssociations)
          .where(inArray(addressAssociations.resourceId, customerIds));
        if (addressIds.length > 0) {
          await transaction.delete(addresses).where(inArray(addresses.id, addressIds));
        }
        await transaction.delete(customers).where(inArray(customers.id, customerIds));
        await transaction.execute(sql`SET FOREIGN_KEY_CHECKS = 1`);
      });
    } finally {
      await app.close();
    }
  });

  it('saves addresses, keeping one default per type', async () => {
    const first = await service.add(owner, newAddress());
    const second = await service.add(owner, newAddress({ line1: '2 Market Street' }));
    const billing = await service.add(owner, newAddress({ addressType: ADDRESS_TYPE.BILLING }));

    const list = await service.list(owner);
    expect(list.map((item) => [item.id, item.addressType, item.isDefault])).toEqual(
      expect.arrayContaining([
        [first, ADDRESS_TYPE.SHIPPING, true],
        [second, ADDRESS_TYPE.SHIPPING, false],
        [billing, ADDRESS_TYPE.BILLING, true],
      ]),
    );
    expect((await service.get(owner, first)).countryCode).toBe('US');
  });

  it('moves the default so a type never has two', async () => {
    const [first, second] = (await service.list(owner))
      .filter((item) => item.addressType === ADDRESS_TYPE.SHIPPING)
      .map((item) => item.id);
    await service.update(owner, second, { isDefault: true });
    const shipping = (await service.list(owner)).filter(
      (item) => item.addressType === ADDRESS_TYPE.SHIPPING,
    );
    expect(shipping.filter((item) => item.isDefault).map((item) => item.id)).toEqual([second]);
    expect(shipping.map((item) => item.id)).toContain(first);
  });

  it('changes address fields and the type', async () => {
    const [target] = await service.list(owner);
    await service.update(owner, target.id, { city: 'Oakland', addressType: ADDRESS_TYPE.BILLING });
    expect(await service.get(owner, target.id)).toMatchObject({
      city: 'Oakland',
      addressType: ADDRESS_TYPE.BILLING,
    });
  });

  it('hides one customer’s addresses from another', async () => {
    const [mine] = await service.list(owner);
    await expect(service.get(other, mine.id)).rejects.toMatchObject({
      code: ERROR_CODE.ADDRESS_NOT_FOUND,
    });
    await expect(service.delete(other, mine.id)).rejects.toMatchObject({
      code: ERROR_CODE.ADDRESS_NOT_FOUND,
    });
    expect(await service.list(other)).toEqual([]);
  });

  it('soft-deletes the link and the address, and a new default can follow', async () => {
    const [target] = await service.list(owner);
    await service.delete(owner, target.id);
    await expect(service.get(owner, target.id)).rejects.toMatchObject({
      code: ERROR_CODE.ADDRESS_NOT_FOUND,
    });
    const [row] = await connection.db.select().from(addresses).where(eq(addresses.id, target.id));
    expect(row.deletedAt).not.toBeNull();
    expect(row.deletedBy).toBe(owner.actorId);
    const links = await connection.db
      .select()
      .from(addressAssociations)
      .where(eq(addressAssociations.addressId, target.id));
    expect(links.every((link) => link.deletedAt !== null)).toBe(true);

    await service.add(owner, newAddress({ addressType: target.addressType, isDefault: true }));
  });

  it('stops at the limit', async () => {
    const room = 20 - (await service.list(other)).length;
    for (let index = 0; index < room; index += 1) {
      await service.add(other, newAddress({ line1: `${index} Main Street` }));
    }
    await expect(service.add(other, newAddress())).rejects.toMatchObject({
      code: ERROR_CODE.ADDRESS_LIMIT_REACHED,
    });
  });
});
