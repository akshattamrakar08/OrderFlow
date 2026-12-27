import { sql } from 'drizzle-orm';
import { bigint, check, foreignKey, index, int, mysqlTable } from 'drizzle-orm/mysql-core';
import { orders } from './orders.schema';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const orderItems = mysqlTable(
  'order_items',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    orderId: bigint('order_id', { mode: 'number', unsigned: true }).notNull(),
    productId: bigint('product_id', { mode: 'number', unsigned: true }).notNull(),
    quantity: int('quantity', { unsigned: true }).notNull(),
    unitPrice: bigint('unit_price', { mode: 'number', unsigned: true }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('order_items', table, userIdentities.id),
    index('idx_order_items_order_id').on(table.orderId),
    index('idx_order_items_product_id').on(table.productId),
    foreignKey({
      name: 'fk_order_items_order_id',
      columns: [table.orderId],
      foreignColumns: [orders.id],
    }),
    check('chk_order_items_quantity', sql`${table.quantity} > 0`),
  ],
);
