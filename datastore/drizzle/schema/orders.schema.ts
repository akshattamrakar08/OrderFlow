import { bigint, foreignKey, index, mysqlEnum, mysqlTable } from 'drizzle-orm/mysql-core';
import { ORDER_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const orders = mysqlTable(
  'orders',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    userIdentityId: bigint('user_identity_id', { mode: 'number', unsigned: true }).notNull(),
    status: mysqlEnum('status', enumValues(ORDER_STATUS)).notNull().default(ORDER_STATUS.PENDING),
    totalAmount: bigint('total_amount', { mode: 'number', unsigned: true }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('orders', table, userIdentities.id),
    index('idx_orders_user_identity_id').on(table.userIdentityId),
    index('idx_orders_status').on(table.status),
    foreignKey({
      name: 'fk_orders_user_identity_id',
      columns: [table.userIdentityId],
      foreignColumns: [userIdentities.id],
    }),
  ],
);
