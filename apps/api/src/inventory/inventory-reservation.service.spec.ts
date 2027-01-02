import { ERROR_CODE } from '@utility/errors';
import { InventoryReservationService } from './inventory-reservation.service';

const TX = { tx: true } as never;

function setup(
  items = [
    { productId: 9, quantity: 1 },
    { productId: 3, quantity: 2 },
  ],
) {
  const inventory = {
    reserveAvailable: jest.fn().mockResolvedValue(true),
    sell: jest.fn().mockResolvedValue(true),
    release: jest.fn().mockResolvedValue(true),
  };
  const orderItems = { getByOrderId: jest.fn().mockResolvedValue(items) };
  const service = new InventoryReservationService({ dao: { inventory, orderItems } } as never);
  return { inventory, service };
}

describe('InventoryReservationService', () => {
  it('holds every item, in product order', async () => {
    const { inventory, service } = setup();
    await service.reserve(5, 77, TX);
    expect(inventory.reserveAvailable.mock.calls).toEqual([
      [3, 2, 77, TX],
      [9, 1, 77, TX],
    ]);
  });

  it('throws when an item has too few units, so the caller rolls the rest back', async () => {
    const { inventory, service } = setup();
    inventory.reserveAvailable.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(service.reserve(5, 77, TX)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
    });
  });

  it('tryReserve holds everything and says so', async () => {
    const { inventory, service } = setup();
    expect(await service.tryReserve(5, 77, TX)).toBe(true);
    expect(inventory.reserveAvailable).toHaveBeenCalledTimes(2);
    expect(inventory.release).not.toHaveBeenCalled();
  });

  it('tryReserve gives back what it took when a later item is short, and does not throw', async () => {
    const { inventory, service } = setup();
    inventory.reserveAvailable.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect(await service.tryReserve(5, 77, TX)).toBe(false);
    expect(inventory.release.mock.calls).toEqual([[3, 2, 77, TX]]);
  });

  it('sells and releases the held units', async () => {
    const { inventory, service } = setup();
    await service.commit(5, 77, TX);
    await service.release(5, 77, TX);
    expect(inventory.sell).toHaveBeenCalledTimes(2);
    expect(inventory.release).toHaveBeenCalledTimes(2);
  });

  it('refuses to commit or release units that are not held', async () => {
    const { inventory, service } = setup();
    inventory.sell.mockResolvedValue(false);
    inventory.release.mockResolvedValue(false);
    await expect(service.commit(5, 77, TX)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_NOT_RESERVED,
    });
    await expect(service.release(5, 77, TX)).rejects.toMatchObject({
      code: ERROR_CODE.INVENTORY_NOT_RESERVED,
    });
  });
});
