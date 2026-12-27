import { sql } from 'drizzle-orm';
import { bigint, datetime, foreignKey, index, mysqlEnum, mysqlTable } from 'drizzle-orm/mysql-core';
import { ORDER_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { customers } from './customers.schema';

export const orders = mysqlTable(
  'orders',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    customerId: bigint('customer_id', { mode: 'number', unsigned: true }).notNull(),
    status: mysqlEnum('status', enumValues(ORDER_STATUS)).notNull().default(ORDER_STATUS.PENDING),
    totalAmount: bigint('total_amount', { mode: 'number', unsigned: true }).notNull(),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    index('idx_orders_customer_id').on(table.customerId),
    index('idx_orders_status').on(table.status),
    foreignKey({
      name: 'fk_orders_customer_id',
      columns: [table.customerId],
      foreignColumns: [customers.id],
    }),
  ],
);
