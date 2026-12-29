import { and, asc, eq, isNull } from 'drizzle-orm';
import type { OrderItemsDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { orderItems } from '../schema/order-items.schema';
import type { NewOrderItemRow, OrderItemRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class OrderItemsDrizzleDao extends BaseDao implements OrderItemsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'order_items');
  }

  addAll(rows: NewOrderItemRow[], transaction?: Transaction): Promise<void> {
    return this.run('addAll', { rows: rows.length }, transaction, async () => {
      await this.executor(transaction).insert(orderItems).values(rows);
    });
  }

  getByOrderId(orderId: number, transaction?: Transaction): Promise<OrderItemRow[]> {
    return this.run('getByOrderId', { orderId }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(orderItems)
        .where(and(eq(orderItems.orderId, orderId), isNull(orderItems.deletedAt)))
        .orderBy(asc(orderItems.id)),
    );
  }
}
