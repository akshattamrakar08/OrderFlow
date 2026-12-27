import { and, eq, isNull, type SQL, inArray } from 'drizzle-orm';
import type { AddressesDao } from '../interfaces/dao.interface';
import { addresses } from '../schema/addresses.schema';
import type { Changes, NewAddressRow, AddressRow } from '../types/row.type';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

export class AddressesDrizzleDao extends BaseDao implements AddressesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'addresses');
  }

  add(row: NewAddressRow, transaction?: Transaction): Promise<AddressRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction).insert(addresses).values(row);
      return this.getLiveOrFail(result.insertId, transaction);
    });
  }

  update(
    id: number,
    changes: Changes<NewAddressRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressRow | undefined> {
    return this.run('update', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(addresses)
        .set({ ...changes, updatedBy: actorId })
        .where(this.liveById(id));
      return this.getLive(eq(addresses.id, id), transaction);
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(addresses)
        .set(softDeleteValues(actorId))
        .where(this.liveById(id));
      return affectedRows(result) > 0;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<AddressRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(addresses.id, id), transaction),
    );
  }

  getByIds(ids: number[], transaction?: Transaction): Promise<AddressRow[]> {
    return this.run('getByIds', { count: ids.length }, transaction, async () => {
      if (ids.length === 0) {
        return [];
      }
      return this.executor(transaction)
        .select()
        .from(addresses)
        .where(and(inArray(addresses.id, ids), isNull(addresses.deletedAt)));
    });
  }

  private liveById(id: number): SQL | undefined {
    return and(eq(addresses.id, id), isNull(addresses.deletedAt));
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<AddressRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(addresses)
      .where(and(where, isNull(addresses.deletedAt)))
      .limit(1);
    return row;
  }

  private async getLiveOrFail(id: number, transaction?: Transaction): Promise<AddressRow> {
    const row = await this.getLive(eq(addresses.id, id), transaction);
    if (!row) {
      throw new Error(`addresses row ${id} not found right after insert`);
    }
    return row;
  }
}
