import { sql } from 'drizzle-orm';
import {
  type AnyMySqlColumn,
  bigint,
  check,
  datetime,
  foreignKey,
  tinyint,
} from 'drizzle-orm/mysql-core';

export const auditColumns = () => ({
  createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
  createdBy: bigint('created_by', { mode: 'number', unsigned: true }).notNull(),
  updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(3)`),
  updatedBy: bigint('updated_by', { mode: 'number', unsigned: true }).notNull(),
  deletedAt: datetime('deleted_at', { mode: 'date', fsp: 3 }),
  deletedBy: bigint('deleted_by', { mode: 'number', unsigned: true }),
});

interface AuditTable {
  createdBy: AnyMySqlColumn;
  updatedBy: AnyMySqlColumn;
  deletedAt: AnyMySqlColumn;
  deletedBy: AnyMySqlColumn;
}

export const auditConstraints = (
  tableName: string,
  table: AuditTable,
  identityId: AnyMySqlColumn,
) => [
  foreignKey({
    name: `fk_${tableName}_created_by`,
    columns: [table.createdBy],
    foreignColumns: [identityId],
  }),
  foreignKey({
    name: `fk_${tableName}_updated_by`,
    columns: [table.updatedBy],
    foreignColumns: [identityId],
  }),
  foreignKey({
    name: `fk_${tableName}_deleted_by`,
    columns: [table.deletedBy],
    foreignColumns: [identityId],
  }),
  check(
    `chk_${tableName}_deleted`,
    sql`(${table.deletedAt} IS NULL) = (${table.deletedBy} IS NULL)`,
  ),
];

export const liveColumn = () =>
  tinyint('is_live').generatedAlwaysAs(sql`IF(deleted_at IS NULL, 1, NULL)`, { mode: 'virtual' });
