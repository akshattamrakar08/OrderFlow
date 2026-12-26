import { sql } from 'drizzle-orm';
import { bigint, datetime, int, mysqlTable, uniqueIndex } from 'drizzle-orm/mysql-core';

export const inventory = mysqlTable(
  'inventory',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    productId: bigint('product_id', { mode: 'number', unsigned: true }).notNull(),
    available: int('available', { unsigned: true }).notNull().default(0),
    reserved: int('reserved', { unsigned: true }).notNull().default(0),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [uniqueIndex('uq_inventory_product_id').on(table.productId)],
);
