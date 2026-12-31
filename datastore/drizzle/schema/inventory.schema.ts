import {
  bigint,
  check,
  foreignKey,
  int,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { sql } from 'drizzle-orm';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { currencies } from './currencies.schema';
import { userIdentities } from './user-identities.schema';

export const inventory = mysqlTable(
  'inventory',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    sku: varchar('sku', { length: 64 }).notNull(),
    name: varchar('name', { length: 200 }).notNull(),
    description: varchar('description', { length: 1000 }),
    unitPrice: bigint('unit_price', { mode: 'number', unsigned: true }),
    currencyId: bigint('currency_id', { mode: 'number', unsigned: true }).notNull(),
    quantity: int('quantity', { unsigned: true }).notNull().default(0),
    available: int('available', { unsigned: true }).notNull().default(0),
    reserved: int('reserved', { unsigned: true }).notNull().default(0),
    version: int('version', { unsigned: true }).notNull().default(0),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('inventory', table, userIdentities.id),
    uniqueIndex('uq_inventory_sku').on(table.sku, table.isLive),
    foreignKey({
      name: 'fk_inventory_currency_id',
      columns: [table.currencyId],
      foreignColumns: [currencies.id],
    }),
    check(
      'chk_inventory_quantity',
      sql`${table.quantity} = ${table.available} + ${table.reserved}`,
    ),
  ],
);
