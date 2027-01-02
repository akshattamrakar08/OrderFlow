import { and, count, desc, eq, gte, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import type { InventoryDao, InventoryDetailsChanges } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { inventory } from '../schema/inventory.schema';
import type { InventoryRow, NewInventoryRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

const bumpVersion = sql`${inventory.version} + 1`;

export class InventoryDrizzleDao extends BaseDao implements InventoryDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'inventory');
  }

  add(row: NewInventoryRow, transaction?: Transaction): Promise<InventoryRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction).insert(inventory).values(row);
      const inserted = await this.getLive(eq(inventory.id, result.insertId), transaction);
      if (!inserted) {
        throw new Error(`inventory row ${result.insertId} not found right after insert`);
      }
      return inserted;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<InventoryRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(inventory.id, id), transaction),
    );
  }

  getBySku(sku: string, transaction?: Transaction): Promise<InventoryRow | undefined> {
    return this.run('getBySku', {}, transaction, () =>
      this.getLive(eq(inventory.sku, sku), transaction),
    );
  }

  getByIds(ids: number[], transaction?: Transaction): Promise<InventoryRow[]> {
    return this.run('getByIds', { ids }, transaction, async () =>
      ids.length === 0
        ? []
        : this.executor(transaction)
            .select()
            .from(inventory)
            .where(and(inArray(inventory.id, ids), isNull(inventory.deletedAt))),
    );
  }

  getAll(limit: number, offset: number, transaction?: Transaction): Promise<InventoryRow[]> {
    return this.run('getAll', { limit, offset }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(inventory)
        .where(isNull(inventory.deletedAt))
        .orderBy(desc(inventory.createdAt), desc(inventory.id))
        .limit(limit)
        .offset(offset),
    );
  }

  count(transaction?: Transaction): Promise<number> {
    return this.run('count', {}, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select({ total: count() })
        .from(inventory)
        .where(isNull(inventory.deletedAt));
      return row.total;
    });
  }

  update(
    id: number,
    changes: InventoryDetailsChanges,
    actorId: number,
    transaction?: Transaction,
  ): Promise<InventoryRow | undefined> {
    return this.run('update', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(inventory)
        .set({ ...changes, updatedBy: actorId, version: bumpVersion })
        .where(and(eq(inventory.id, id), isNull(inventory.deletedAt)));
      return this.getLive(eq(inventory.id, id), transaction);
    });
  }

  updateQuantity(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('updateQuantity', { id, quantity, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(inventory)
        .set({
          quantity,
          available: sql`${quantity} - ${inventory.reserved}`,
          version: bumpVersion,
          updatedBy: actorId,
        })
        .where(
          and(
            eq(inventory.id, id),
            isNull(inventory.deletedAt),
            gte(sql`${quantity}`, inventory.reserved),
          ),
        );
      return affectedRows(result) > 0;
    });
  }

  reserve(
    id: number,
    quantity: number,
    expectedVersion: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run(
      'reserve',
      { id, quantity, expectedVersion, actorId },
      transaction,
      async () => {
        const [result] = await this.executor(transaction)
          .update(inventory)
          .set({
            available: sql`${inventory.available} - ${quantity}`,
            reserved: sql`${inventory.reserved} + ${quantity}`,
            version: bumpVersion,
            updatedBy: actorId,
          })
          .where(
            and(
              eq(inventory.id, id),
              eq(inventory.version, expectedVersion),
              gte(inventory.available, quantity),
              isNull(inventory.deletedAt),
            ),
          );
        return affectedRows(result) > 0;
      },
    );
  }

  reserveAvailable(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('reserveAvailable', { id, quantity, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(inventory)
        .set({
          available: sql`${inventory.available} - ${quantity}`,
          reserved: sql`${inventory.reserved} + ${quantity}`,
          version: bumpVersion,
          updatedBy: actorId,
        })
        .where(
          and(
            eq(inventory.id, id),
            gte(inventory.available, quantity),
            isNull(inventory.deletedAt),
          ),
        );
      return affectedRows(result) > 0;
    });
  }

  release(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('release', { id, quantity, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(inventory)
        .set({
          available: sql`${inventory.available} + ${quantity}`,
          reserved: sql`${inventory.reserved} - ${quantity}`,
          version: bumpVersion,
          updatedBy: actorId,
        })
        .where(
          and(eq(inventory.id, id), gte(inventory.reserved, quantity), isNull(inventory.deletedAt)),
        );
      return affectedRows(result) > 0;
    });
  }

  sell(id: number, quantity: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('sell', { id, quantity, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(inventory)
        .set({
          quantity: sql`${inventory.quantity} - ${quantity}`,
          reserved: sql`${inventory.reserved} - ${quantity}`,
          version: bumpVersion,
          updatedBy: actorId,
        })
        .where(
          and(eq(inventory.id, id), gte(inventory.reserved, quantity), isNull(inventory.deletedAt)),
        );
      return affectedRows(result) > 0;
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(inventory)
        .set({ ...softDeleteValues(actorId), version: bumpVersion })
        .where(and(eq(inventory.id, id), isNull(inventory.deletedAt)));
      return affectedRows(result) > 0;
    });
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<InventoryRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(inventory)
      .where(and(where, isNull(inventory.deletedAt)))
      .limit(1);
    return row;
  }
}
