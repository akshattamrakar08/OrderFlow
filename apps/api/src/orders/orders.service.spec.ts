import { DatabaseError, ORDER_STATUS, OUTBOX_EVENT_TYPE } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { OrdersService } from './orders.service';

const ACTOR = 80_000_000_000_100;
const TRANSACTION = { transaction: true };
const KEY = 'key-1';
const REQUEST = {
  items: [
    { productId: 1, quantity: 2 },
    { productId: 2, quantity: 1 },
  ],
};

function setup() {
  const inventory = {
    getByIds: jest.fn().mockResolvedValue([
      { id: 1, unitPrice: 500, available: 10, currencyId: 3 },
      { id: 2, unitPrice: 250, available: 10, currencyId: 3 },
    ]),
  };
  const currencies = {
    getById: jest.fn().mockResolvedValue({ id: 3, code: 'INR', isSupported: 1 }),
    getByIds: jest.fn().mockResolvedValue([{ id: 3, code: 'INR' }]),
  };
  const orders = {
    add: jest.fn().mockResolvedValue({ id: 10 }),
    getById: jest.fn(),
    getByUser: jest.fn().mockResolvedValue([]),
    countByUser: jest.fn().mockResolvedValue(0),
    getByIdempotencyKey: jest.fn().mockResolvedValue(undefined),
  };
  const orderItems = { addAll: jest.fn(), getByOrderId: jest.fn().mockResolvedValue([]) };
  const outboxEvents = { add: jest.fn() };
  const database = {
    dao: { inventory, orders, orderItems, outboxEvents, currencies },
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const service = new OrdersService(database as never);
  return { inventory, orders, orderItems, outboxEvents, currencies, service };
}

/** The request hash the service stores for `REQUEST`. */
async function storedHash(): Promise<string> {
  const { orders, service } = setup();
  await service.add(ACTOR, KEY, REQUEST);
  return (orders.add.mock.calls[0][0] as { requestHash: string }).requestHash;
}

describe('OrdersService', () => {
  describe('add', () => {
    it('refuses an order the available stock cannot cover, and saves nothing', async () => {
      const { inventory, orders, service } = setup();
      inventory.getByIds.mockResolvedValue([
        { id: 1, unitPrice: 500, available: 1, currencyId: 3 },
        { id: 2, unitPrice: 250, available: 10, currencyId: 3 },
      ]);
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
      });
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('refuses an order whose items are priced in different currencies', async () => {
      const { inventory, orders, service } = setup();
      inventory.getByIds.mockResolvedValue([
        { id: 1, unitPrice: 500, available: 10, currencyId: 3 },
        { id: 2, unitPrice: 250, available: 10, currencyId: 4 },
      ]);
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_MIXED_CURRENCIES,
      });
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('refuses to place an order when the currency is not supported', async () => {
      const { currencies, orders, service } = setup();
      currencies.getById.mockResolvedValue({ id: 3, code: 'INR', isSupported: 0 });
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_CURRENCY_NOT_SUPPORTED,
      });
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('prices the items from inventory and saves everything in one transaction', async () => {
      const { orders, orderItems, outboxEvents, service } = setup();
      await expect(service.add(ACTOR, KEY, REQUEST)).resolves.toBe(10);
      expect(orders.add).toHaveBeenCalledWith(
        expect.objectContaining({
          userIdentityId: ACTOR,
          totalAmount: 1250,
          currencyId: 3,
          idempotencyKey: KEY,
        }),
        TRANSACTION,
      );
      expect(orderItems.addAll).toHaveBeenCalledWith(
        [
          expect.objectContaining({ orderId: 10, productId: 1, quantity: 2, unitPrice: 500 }),
          expect.objectContaining({ orderId: 10, productId: 2, quantity: 1, unitPrice: 250 }),
        ],
        TRANSACTION,
      );
      expect(outboxEvents.add).toHaveBeenCalledWith(
        expect.objectContaining({ aggregateId: 10, type: OUTBOX_EVENT_TYPE.ORDER_CREATED }),
        TRANSACTION,
      );
    });

    it('refuses an unknown product, without writing', async () => {
      const { inventory, orders, service } = setup();
      inventory.getByIds.mockResolvedValue([{ id: 1, unitPrice: 500 }]);
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_NOT_FOUND,
      });
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('refuses a product without a price, without writing', async () => {
      const { inventory, orders, service } = setup();
      inventory.getByIds.mockResolvedValue([
        { id: 1, unitPrice: 500 },
        { id: 2, unitPrice: null },
      ]);
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_NOT_PRICED,
      });
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('returns the earlier order when a request is repeated, in any item order', async () => {
      const requestHash = await storedHash();
      const { orders, service } = setup();
      orders.getByIdempotencyKey.mockResolvedValue({ id: 7, requestHash });
      const reversed = { items: [...REQUEST.items].reverse() };
      await expect(service.add(ACTOR, KEY, reversed)).resolves.toBe(7);
      expect(orders.add).not.toHaveBeenCalled();
    });

    it('refuses a key that was used for different items', async () => {
      const { orders, service } = setup();
      orders.getByIdempotencyKey.mockResolvedValue({ id: 7, requestHash: 'other' });
      await expect(service.add(ACTOR, KEY, REQUEST)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_IDEMPOTENCY_KEY_REUSED,
      });
    });

    it('answers with the winner when two requests race for one key', async () => {
      const requestHash = await storedHash();
      const { orders, service } = setup();
      orders.getByIdempotencyKey
        .mockResolvedValueOnce(undefined)
        .mockResolvedValue({ id: 7, requestHash });
      orders.add.mockRejectedValue(
        new DatabaseError(ERROR_CODE.DATABASE_DUPLICATE_ENTRY, 'orders.add', 'ER_DUP_ENTRY'),
      );
      await expect(service.add(ACTOR, KEY, REQUEST)).resolves.toBe(7);
    });
  });

  describe('list', () => {
    it('returns a page of the signed-in user orders', async () => {
      const { orders, service } = setup();
      orders.getByUser.mockResolvedValue([
        { id: 11, currencyId: 3 },
        { id: 10, currencyId: 3 },
      ]);
      orders.countByUser.mockResolvedValue(3);
      const page = await service.list(ACTOR, 2, 0);
      expect(orders.getByUser).toHaveBeenCalledWith(ACTOR, 2, 0);
      expect(orders.countByUser).toHaveBeenCalledWith(ACTOR);
      expect(page.items.map((order) => order.id)).toEqual([11, 10]);
      expect(page.items.map((order) => order.currency)).toEqual(['INR', 'INR']);
      expect(page).toMatchObject({ total: 3, limit: 2, offset: 0 });
    });
  });

  describe('get', () => {
    const order = {
      id: 10,
      userIdentityId: ACTOR,
      status: ORDER_STATUS.PENDING,
      totalAmount: 1000,
      currencyId: 3,
      createdAt: new Date('2026-12-29T10:00:00Z'),
    };

    it('returns the order with its items', async () => {
      const { orders, orderItems, service } = setup();
      orders.getById.mockResolvedValue(order);
      orderItems.getByOrderId.mockResolvedValue([{ productId: 1, quantity: 2, unitPrice: 500 }]);
      await expect(service.get(10, ACTOR)).resolves.toMatchObject({
        id: 10,
        status: ORDER_STATUS.PENDING,
        totalAmount: 1000,
        currency: 'INR',
        items: [{ productId: 1, quantity: 2, unitPrice: 500 }],
      });
    });

    it.each([
      ['is missing', undefined],
      ['belongs to someone else', { ...order, userIdentityId: ACTOR + 1 }],
    ])('reports an order that %s as not found', async (_case, found) => {
      const { orders, service } = setup();
      orders.getById.mockResolvedValue(found);
      await expect(service.get(10, ACTOR)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_NOT_FOUND,
      });
    });
  });
});
