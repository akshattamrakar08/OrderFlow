import { sql } from 'drizzle-orm';
import {
  type AnyMySqlColumn,
  bigint,
  check,
  datetime,
  foreignKey,
  tinyint,
} from 'drizzle-orm/mysql-core';

/**
 * The columns every table carries besides `id`: when and by whom a row was created, last updated
 * and soft-deleted. "By whom" is always a `user_identities.id`; parts of the system have identities
 * too (`system_users`). A row is never removed: deleting sets `deletedAt` and `deletedBy` together.
 */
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

/** The foreign keys to `user_identities` and the deleted-pair check that go with `auditColumns`. */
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

/**
 * 1 while the row is live, NULL once it is soft-deleted. Put it last in a unique index so the key
 * applies to live rows only: a deleted row keeps its data without blocking a new one. MySQL
 * computes it; never write it.
 */
export const liveColumn = () =>
  tinyint('is_live').generatedAlwaysAs(sql`IF(deleted_at IS NULL, 1, NULL)`, { mode: 'virtual' });
