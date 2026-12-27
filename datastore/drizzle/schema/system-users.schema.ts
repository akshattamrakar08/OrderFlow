import { bigint, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';
import { SYSTEM_COMPONENT } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/** One row per part of the system that changes data. Its identity is the row's `user_identities` twin. */
export const systemUsers = mysqlTable(
  'system_users',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    component: mysqlEnum('component', enumValues(SYSTEM_COMPONENT)).notNull(),
    description: varchar('description', { length: 255 }),
    ...auditColumns(),
  },
  (table) => [
    uniqueIndex('uq_system_users_component').on(table.component),
    ...auditConstraints('system_users', table, userIdentities.id),
  ],
);
