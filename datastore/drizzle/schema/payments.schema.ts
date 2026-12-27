import {
  bigint,
  foreignKey,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { PAYMENT_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { orders } from './orders.schema';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const payments = mysqlTable(
  'payments',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    orderId: bigint('order_id', { mode: 'number', unsigned: true }).notNull(),
    status: mysqlEnum('status', enumValues(PAYMENT_STATUS))
      .notNull()
      .default(PAYMENT_STATUS.PENDING),
    amount: bigint('amount', { mode: 'number', unsigned: true }).notNull(),
    providerRef: varchar('provider_ref', { length: 255 }),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('payments', table, userIdentities.id),
    uniqueIndex('uq_payments_order_id').on(table.orderId),
    foreignKey({
      name: 'fk_payments_order_id',
      columns: [table.orderId],
      foreignColumns: [orders.id],
    }),
  ],
);
