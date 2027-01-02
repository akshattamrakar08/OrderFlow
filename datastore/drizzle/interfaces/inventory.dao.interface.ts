import type { InventoryRow, NewInventoryRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export type InventoryDetailsChanges = Partial<
  Pick<NewInventoryRow, 'sku' | 'name' | 'description' | 'unitPrice'>
>;

export interface InventoryDao {
  add(row: NewInventoryRow, transaction?: Transaction): Promise<InventoryRow>;
  getById(id: number, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getBySku(sku: string, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<InventoryRow[]>;
  getAll(limit: number, offset: number, transaction?: Transaction): Promise<InventoryRow[]>;
  count(transaction?: Transaction): Promise<number>;
  update(
    id: number,
    changes: InventoryDetailsChanges,
    actorId: number,
    transaction?: Transaction,
  ): Promise<InventoryRow | undefined>;
  /** Sets the quantity and the available units in one statement; false if it would go below reserved. */
  updateQuantity(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /**
   * Moves units from available to reserved, only if the item still has the version the caller read
   * and enough available units. False means someone else changed it first: read again and retry.
   */
  reserve(
    id: number,
    quantity: number,
    expectedVersion: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /**
   * Moves units from available to reserved in one guarded statement, with no version to read
   * first, so many buyers of one item do not retry each other. False if fewer than `quantity`
   * are available.
   */
  reserveAvailable(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Moves reserved units back to available; false if fewer than `quantity` are reserved. */
  release(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Turns reserved units into sold ones (they leave the stock); false if fewer are reserved. */
  sell(id: number, quantity: number, actorId: number, transaction?: Transaction): Promise<boolean>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
