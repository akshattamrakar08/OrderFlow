import { and, eq, isNull, type SQL } from 'drizzle-orm';
import { CUSTOMER_STATUS } from '../../enums/database.enum';
import type { CustomersDao } from '../interfaces/dao.interface';
import { customers } from '../schema/customers.schema';
import type { Changes, NewCustomerRow, CustomerRow } from '../types/row.type';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows, softDeleteValues } from './dao.util';

export class CustomersDrizzleDao extends BaseDao implements CustomersDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'customers');
  }

  add(row: NewCustomerRow, transaction?: Transaction): Promise<CustomerRow> {
    return this.run('add', {}, transaction, async () => {
      const [result] = await this.executor(transaction).insert(customers).values(row);
      return this.getLiveOrFail(result.insertId, transaction);
    });
  }

  update(
    id: number,
    changes: Changes<NewCustomerRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<CustomerRow | undefined> {
    return this.run('update', { id, actorId }, transaction, async () => {
      await this.executor(transaction)
        .update(customers)
        .set({ ...changes, updatedBy: actorId })
        .where(this.liveById(id));
      return this.getLive(eq(customers.id, id), transaction);
    });
  }

  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean> {
    return this.run('delete', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(customers)
        .set({ ...softDeleteValues(actorId), status: CUSTOMER_STATUS.DELETED })
        .where(this.liveById(id));
      return affectedRows(result) > 0;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<CustomerRow | undefined> {
    return this.run('getById', { id }, transaction, () =>
      this.getLive(eq(customers.id, id), transaction),
    );
  }

  private liveById(id: number): SQL | undefined {
    return and(eq(customers.id, id), isNull(customers.deletedAt));
  }

  private async getLive(
    where: SQL | undefined,
    transaction?: Transaction,
  ): Promise<CustomerRow | undefined> {
    const [row] = await this.executor(transaction)
      .select()
      .from(customers)
      .where(and(where, isNull(customers.deletedAt)))
      .limit(1);
    return row;
  }

  private async getLiveOrFail(id: number, transaction?: Transaction): Promise<CustomerRow> {
    const row = await this.getLive(eq(customers.id, id), transaction);
    if (!row) {
      throw new Error(`customers row ${id} not found right after insert`);
    }
    return row;
  }
}
