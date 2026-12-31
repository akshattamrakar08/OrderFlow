import { DatabaseError } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { InventoryService } from './inventory.service';

const ACTOR = 80_000_000_000_100;
const TRANSACTION = { transaction: true };

function row(id: number, over: Record<string, unknown> = {}) {
  return {
    id,
    sku: `SKU-${id}`,
    name: `Item ${id}`,
    description: null,
    currencyId: 3,
    quantity: 10,
    available: 10,
    reserved: 0,
    createdAt: new Date('2026-12-27T10:00:00Z'),
    ...over,
  };
}

function setup() {
  const inventory = {
    add: jest.fn().mockImplementation((value: object) => Promise.resolve({ ...row(30), ...value })),
    getById: jest.fn().mockResolvedValue(row(30)),
    getBySku: jest.fn().mockResolvedValue(undefined),
    getAll: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    update: jest.fn().mockResolvedValue(row(30)),
    updateQuantity: jest.fn().mockResolvedValue(true),
    delete: jest.fn().mockResolvedValue(true),
  };
  const currencies = {
    getByCode: jest.fn().mockResolvedValue({ id: 3, code: 'INR', isSupported: 1 }),
    getByIds: jest.fn().mockResolvedValue([{ id: 3, code: 'INR' }]),
  };
  const database = {
    dao: { inventory, currencies },
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const service = new InventoryService(database as never);
  return { inventory, currencies, service };
}

const REQUEST = { sku: 'TSHIRT-M', name: 'T-shirt', description: 'Cotton', quantity: 25 };

describe('InventoryService', () => {
  describe('add', () => {
    it('puts every unit up for sale and records who added it', async () => {
      const { inventory, service } = setup();
      await expect(service.add(ACTOR, REQUEST)).resolves.toBe(30);
      expect(inventory.add).toHaveBeenCalledWith({
        sku: 'TSHIRT-M',
        name: 'T-shirt',
        description: 'Cotton',
        currencyId: 3,
        quantity: 25,
        available: 25,
        reserved: 0,
        createdBy: ACTOR,
        updatedBy: ACTOR,
      });
    });

    it('refuses to add an item when the currency is not supported, without writing', async () => {
      const { inventory, currencies, service } = setup();
      currencies.getByCode.mockResolvedValue({ id: 3, code: 'INR', isSupported: 0 });
      await expect(service.add(ACTOR, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_CURRENCY_NOT_SUPPORTED,
      });
      expect(inventory.add).not.toHaveBeenCalled();
    });

    it('refuses a SKU that is already in use, without writing', async () => {
      const { inventory, service } = setup();
      inventory.getBySku.mockResolvedValue(row(5));
      await expect(service.add(ACTOR, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_SKU_TAKEN,
      });
      expect(inventory.add).not.toHaveBeenCalled();
    });

    it('gives the same answer when two adds race for one SKU', async () => {
      const { inventory, service } = setup();
      inventory.add.mockRejectedValue(
        new DatabaseError(ERROR_CODE.DATABASE_DUPLICATE_ENTRY, 'inventory.add', 'ER_DUP_ENTRY'),
      );
      await expect(service.add(ACTOR, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_SKU_TAKEN,
      });
    });

    it('lets other database errors through', async () => {
      const { inventory, service } = setup();
      const failure = new DatabaseError(ERROR_CODE.DATABASE_UNKNOWN, 'inventory.add');
      inventory.add.mockRejectedValue(failure);
      await expect(service.add(ACTOR, REQUEST)).rejects.toBe(failure);
    });
  });

  describe('list', () => {
    it('returns a page with the total', async () => {
      const { inventory, service } = setup();
      inventory.getAll.mockResolvedValue([row(2), row(1)]);
      inventory.count.mockResolvedValue(7);
      const page = await service.list(2, 0);
      expect(inventory.getAll).toHaveBeenCalledWith(2, 0);
      expect(page.total).toBe(7);
      expect(page.items.map((item) => item.id)).toEqual([2, 1]);
      expect(page).toMatchObject({ limit: 2, offset: 0 });
    });

    it('uses a default page size', async () => {
      const { inventory, service } = setup();
      await service.list();
      expect(inventory.getAll).toHaveBeenCalledWith(50, 0);
    });
  });

  describe('get', () => {
    it('returns the stock details', async () => {
      const { service } = setup();
      await expect(service.get(30)).resolves.toMatchObject({
        id: 30,
        quantity: 10,
        available: 10,
        reserved: 0,
      });
    });

    it('reports a missing item', async () => {
      const { inventory, service } = setup();
      inventory.getById.mockResolvedValue(undefined);
      await expect(service.get(99)).rejects.toMatchObject({ code: ERROR_CODE.INVENTORY_NOT_FOUND });
    });
  });

  describe('update', () => {
    it('changes only the details that were sent', async () => {
      const { inventory, service } = setup();
      await service.update(30, ACTOR, { name: 'New name' });
      expect(inventory.update).toHaveBeenCalledWith(30, { name: 'New name' }, ACTOR, TRANSACTION);
      expect(inventory.updateQuantity).not.toHaveBeenCalled();
    });

    it('clears the description when it is sent empty', async () => {
      const { inventory, service } = setup();
      await service.update(30, ACTOR, { description: '' });
      expect(inventory.update).toHaveBeenCalledWith(30, { description: null }, ACTOR, TRANSACTION);
    });

    it('changes the quantity through the guarded statement', async () => {
      const { inventory, service } = setup();
      await service.update(30, ACTOR, { quantity: 40 });
      expect(inventory.updateQuantity).toHaveBeenCalledWith(30, 40, ACTOR, TRANSACTION);
      expect(inventory.update).not.toHaveBeenCalled();
    });

    it('does nothing for an empty request', async () => {
      const { inventory, service } = setup();
      await service.update(30, ACTOR, {});
      expect(inventory.update).not.toHaveBeenCalled();
      expect(inventory.updateQuantity).not.toHaveBeenCalled();
    });

    it('reports a missing item', async () => {
      const { inventory, service } = setup();
      inventory.getById.mockResolvedValue(undefined);
      await expect(service.update(99, ACTOR, { name: 'x' })).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_NOT_FOUND,
      });
    });

    it('refuses a quantity below the reserved units, before writing anything', async () => {
      const { inventory, service } = setup();
      inventory.getById.mockResolvedValue(row(30, { quantity: 10, available: 6, reserved: 4 }));
      await expect(service.update(30, ACTOR, { name: 'x', quantity: 3 })).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED,
      });
      expect(inventory.update).not.toHaveBeenCalled();
      expect(inventory.updateQuantity).not.toHaveBeenCalled();
    });

    it('refuses when an order reserves stock between the check and the write', async () => {
      const { inventory, service } = setup();
      inventory.updateQuantity.mockResolvedValue(false);
      await expect(service.update(30, ACTOR, { quantity: 5 })).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_QUANTITY_BELOW_RESERVED,
      });
    });

    it('refuses a SKU that another item uses', async () => {
      const { inventory, service } = setup();
      inventory.getBySku.mockResolvedValue(row(5, { sku: 'TAKEN' }));
      await expect(service.update(30, ACTOR, { sku: 'TAKEN' })).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_SKU_TAKEN,
      });
      expect(inventory.update).not.toHaveBeenCalled();
    });

    it('lets an item keep its own SKU', async () => {
      const { inventory, service } = setup();
      await service.update(30, ACTOR, { sku: 'SKU-30', name: 'Renamed' });
      expect(inventory.getBySku).not.toHaveBeenCalled();
      expect(inventory.update).toHaveBeenCalledWith(
        30,
        { sku: 'SKU-30', name: 'Renamed' },
        ACTOR,
        TRANSACTION,
      );
    });

    it('gives the same answer when two changes race for one SKU', async () => {
      const { inventory, service } = setup();
      inventory.update.mockRejectedValue(
        new DatabaseError(ERROR_CODE.DATABASE_DUPLICATE_ENTRY, 'inventory.update', 'ER_DUP_ENTRY'),
      );
      await expect(service.update(30, ACTOR, { sku: 'NEW' })).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_SKU_TAKEN,
      });
    });
  });

  describe('delete', () => {
    it('soft-deletes as the signed-in user', async () => {
      const { inventory, service } = setup();
      await service.delete(30, ACTOR);
      expect(inventory.delete).toHaveBeenCalledWith(30, ACTOR);
    });

    it('reports a missing item', async () => {
      const { inventory, service } = setup();
      inventory.getById.mockResolvedValue(undefined);
      await expect(service.delete(99, ACTOR)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_NOT_FOUND,
      });
      expect(inventory.delete).not.toHaveBeenCalled();
    });

    it('keeps an item that has units reserved for orders', async () => {
      const { inventory, service } = setup();
      inventory.getById.mockResolvedValue(row(30, { quantity: 10, available: 8, reserved: 2 }));
      await expect(service.delete(30, ACTOR)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_HAS_RESERVED_STOCK,
      });
      expect(inventory.delete).not.toHaveBeenCalled();
    });
  });
});
