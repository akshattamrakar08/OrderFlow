import {
  bigint,
  char,
  mysqlTable,
  smallint,
  tinyint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const currencies = mysqlTable(
  'currencies',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    code: char('code', { length: 3 }).notNull(),
    numericCode: smallint('numeric_code', { unsigned: true }).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    symbol: varchar('symbol', { length: 8 }).notNull(),
    minorUnitDigits: tinyint('minor_unit_digits', { unsigned: true }).notNull(),
    isSupported: tinyint('is_supported').notNull().default(0),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('currencies', table, userIdentities.id),
    uniqueIndex('uq_currencies_code').on(table.code, table.isLive),
  ],
);
