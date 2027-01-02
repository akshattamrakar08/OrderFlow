// Runs the inventory service against the real local MySQL. Run with `yarn test:integration`.
process.env.LOG_LEVEL = 'silent';
process.env.OUTBOX_POLL_INTERVAL_SECONDS = '0';

import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq, like } from 'drizzle-orm';
import type { DatabaseConnection } from '@datastore';
import { BEHAVIOUR_TYPE, SYSTEM_COMPONENT } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { DrizzleDatabaseConnection } from '../../../datastore/drizzle/client';
import { inventory } from '../../../datastore/drizzle/schema/inventory.schema';
import { AppModule } from '../src/app.module';
import { DATASTORE_TOKEN } from '../src/datastore/enums/datastore.enum';
import { InventoryService } from '../src/inventory/inventory.service';

const PREFIX = 'it-inv';

describe('inventory (integration: real MySQL)', () => {
  let app: INestApplication;
  let connection: DrizzleDatabaseConnection;
  let service: InventoryService;
  let actorId: number;
  const sku = (name: string) => `${PREFIX}-${name}-${Date.now()}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    const database = app.get<DatabaseConnection>(DATASTORE_TOKEN.DATABASE);
    connection = database as unknown as DrizzleDatabaseConnection;
    service = new InventoryService(database);

    const apiUser = await database.dao.systemUsers.getByComponent(SYSTEM_COMPONENT.API);
    const link = await database.dao.userIdentityAssociations.getByResource(
      BEHAVIOUR_TYPE.SYSTEM,
      apiUser!.id,
    );
    actorId = link!.userIdentityId;
  });

  afterAll(async () => {
    try {
      await connection.db.delete(inventory).where(like(inventory.sku, `${PREFIX}-%`));
    } finally {
      await app.close();
    }
  });

  it('adds an item with every unit available and none reserved', async () => {
    const code = sku('add');
    const id = await service.add(actorId, {
      sku: code,
      name: 'Mug',
      description: 'Blue',
      quantity: 12,
    });

    expect(await service.get(id)).toMatchObject({
      id,
      sku: code,
      name: 'Mug',
      description: 'Blue',
      quantity: 12,
      available: 12,
      reserved: 0,
    });
    const [row] = await connection.db.select().from(inventory).where(eq(inventory.id, id));
    expect(row).toMatchObject({ createdBy: actorId, updatedBy: actorId, deletedAt: null });
  });

  it('accepts an item with no stock yet', async () => {
    const id = await service.add(actorId, { sku: sku('zero'), name: 'Coming soon', quantity: 0 });
    expect(await service.get(id)).toMatchObject({ quantity: 0, available: 0, description: null });
  });

  it('refuses a SKU that is in use', async () => {
    const code = sku('dup');
    await service.add(actorId, { sku: code, name: 'First', quantity: 1 });
    await expect(
      service.add(actorId, { sku: code, name: 'Second', quantity: 1 }),
    ).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_SKU_TAKEN,
    });
  });

  it('handles two adds of one SKU at the same moment with one winner', async () => {
    const code = sku('race');
    const results = await Promise.allSettled([
      service.add(actorId, { sku: code, name: 'A', quantity: 1 }),
      service.add(actorId, { sku: code, name: 'B', quantity: 1 }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const lost = results.find((result) => result.status === 'rejected') as PromiseRejectedResult;
    expect(lost.reason).toMatchObject({ code: ERROR_CODE.INVENTORY_SKU_TAKEN });
  });

  it('lists the newest first and pages through them', async () => {
    const first = await service.add(actorId, { sku: sku('page-1'), name: 'One', quantity: 1 });
    await new Promise((resolve) => setTimeout(resolve, 5));
    const second = await service.add(actorId, { sku: sku('page-2'), name: 'Two', quantity: 1 });

    const page = await service.list(2, 0);
    expect(page.items.map((item) => item.id).slice(0, 2)).toEqual([second, first]);
    expect(page.total).toBeGreaterThanOrEqual(2);
    expect(page).toMatchObject({ limit: 2, offset: 0 });

    const next = await service.list(1, 1);
    expect(next.items).toHaveLength(1);
    expect(next.items[0].id).toBe(first);
  });

  it('changes details and quantity, keeping quantity = available + reserved', async () => {
    const id = await service.add(actorId, { sku: sku('edit'), name: 'Before', quantity: 10 });
    await connection.db
      .update(inventory)
      .set({ available: 7, reserved: 3 })
      .where(eq(inventory.id, id));

    await service.update(id, actorId, {
      name: 'After',
      description: 'Now described',
      quantity: 20,
    });

    expect(await service.get(id)).toMatchObject({
      name: 'After',
      description: 'Now described',
      quantity: 20,
      available: 17,
      reserved: 3,
    });
    await service.update(id, actorId, { description: '' });
    expect((await service.get(id)).description).toBeNull();
  });

  it('never lowers the quantity below the reserved units', async () => {
    const id = await service.add(actorId, { sku: sku('floor'), name: 'Floor', quantity: 10 });
    await connection.db
      .update(inventory)
      .set({ available: 6, reserved: 4 })
      .where(eq(inventory.id, id));

    await expect(service.update(id, actorId, { quantity: 3 })).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED,
    });
    await service.update(id, actorId, { quantity: 4 });
    expect(await service.get(id)).toMatchObject({ quantity: 4, available: 0, reserved: 4 });
  });

  it('changes the SKU only to one that is free', async () => {
    const first = sku('sku-a');
    const second = sku('sku-b');
    const a = await service.add(actorId, { sku: first, name: 'A', quantity: 1 });
    await service.add(actorId, { sku: second, name: 'B', quantity: 1 });

    await expect(service.update(a, actorId, { sku: second })).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_SKU_TAKEN,
    });
    await service.update(a, actorId, { sku: sku('sku-c') });
    expect((await service.get(a)).sku).toContain('sku-c');
  });

  it('reports an item that does not exist or was removed', async () => {
    const id = await service.add(actorId, { sku: sku('gone'), name: 'Gone', quantity: 1 });
    await service.delete(id, actorId);
    await expect(service.update(id, actorId, { name: 'x' })).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_NOT_FOUND,
    });
  });

  it('removes an item softly, hides it, and frees its SKU', async () => {
    const code = sku('remove');
    const id = await service.add(actorId, { sku: code, name: 'Old', quantity: 3 });
    const before = (await service.list(100, 0)).total;

    await service.delete(id, actorId);

    await expect(service.get(id)).rejects.toMatchObject({ code: ERROR_CODE.INVENTORY_NOT_FOUND });
    expect((await service.list(100, 0)).total).toBe(before - 1);
    const [row] = await connection.db.select().from(inventory).where(eq(inventory.id, id));
    expect(row.deletedAt).not.toBeNull();
    expect(row.deletedBy).toBe(actorId);

    const again = await service.add(actorId, { sku: code, name: 'New', quantity: 4 });
    expect(again).not.toBe(id);
    await expect(service.delete(id, actorId)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_NOT_FOUND,
    });
  });

  it('keeps an item while units are reserved for orders', async () => {
    const id = await service.add(actorId, { sku: sku('held'), name: 'Held', quantity: 5 });
    await connection.db
      .update(inventory)
      .set({ available: 3, reserved: 2 })
      .where(eq(inventory.id, id));
    await expect(service.delete(id, actorId)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK,
    });
    expect(await service.get(id)).toMatchObject({ quantity: 5, available: 3, reserved: 2 });
  });
});
