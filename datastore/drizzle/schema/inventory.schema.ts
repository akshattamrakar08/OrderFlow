import { bigint, int, mysqlTable, uniqueIndex } from 'drizzle-orm/mysql-core';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const inventory = mysqlTable(
  'inventory',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    productId: bigint('product_id', { mode: 'number', unsigned: true }).notNull(),
    available: int('available', { unsigned: true }).notNull().default(0),
    reserved: int('reserved', { unsigned: true }).notNull().default(0),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('inventory', table, userIdentities.id),
    uniqueIndex('uq_inventory_product_id').on(table.productId),
  ],
);
