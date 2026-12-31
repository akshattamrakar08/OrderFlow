import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { ORDER_STATUS } from '../../enums/database.enum';
import type { OrdersDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { orders } from '../schema/orders.schema';
import type { NewOrderRow, OrderRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class OrdersDrizzleDao extends BaseDao implements OrdersDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'orders');
  }

  add(row: NewOrderRow, transaction?: Transaction): Promise<OrderRow> {
    return this.run('add', {}, transaction, async () => {
      const executor = this.executor(transaction);
      const [result] = await executor.insert(orders).values(row);
      const [inserted] = await executor.select().from(orders).where(eq(orders.id, result.insertId));
      return inserted;
    });
  }

  getById(id: number, transaction?: Transaction): Promise<OrderRow | undefined> {
    return this.run('getById', { id }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(orders)
        .where(and(eq(orders.id, id), isNull(orders.deletedAt)))
        .limit(1);
      return row;
    });
  }

  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<OrderRow[]> {
    return this.run('getByUser', { userIdentityId, limit, offset }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(orders)
        .where(and(eq(orders.userIdentityId, userIdentityId), isNull(orders.deletedAt)))
        .orderBy(desc(orders.createdAt), desc(orders.id))
        .limit(limit)
        .offset(offset),
    );
  }

  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number> {
    return this.run('countByUser', { userIdentityId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select({ total: count() })
        .from(orders)
        .where(and(eq(orders.userIdentityId, userIdentityId), isNull(orders.deletedAt)));
      return row.total;
    });
  }

  getByIdempotencyKey(
    userIdentityId: number,
    idempotencyKey: string,
    transaction?: Transaction,
  ): Promise<OrderRow | undefined> {
    return this.run('getByIdempotencyKey', { userIdentityId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(orders)
        .where(
          and(eq(orders.userIdentityId, userIdentityId), eq(orders.idempotencyKey, idempotencyKey)),
        )
        .limit(1);
      return row;
    });
  }

  transition(
    id: number,
    from: ORDER_STATUS[],
    to: ORDER_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('transition', { id, from, to, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(orders)
        .set({ status: to, updatedBy: actorId })
        .where(and(eq(orders.id, id), inArray(orders.status, from), isNull(orders.deletedAt)));
      return affectedRows(result) > 0;
    });
  }
}
