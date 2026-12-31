import {
  bigint,
  datetime,
  index,
  foreignKey,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { PAYMENT_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { currencies } from './currencies.schema';
import { integrations } from './integrations.schema';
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
    currencyId: bigint('currency_id', { mode: 'number', unsigned: true }).notNull(),
    integrationId: bigint('integration_id', { mode: 'number', unsigned: true }).notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('payments', table, userIdentities.id),
    index('idx_payments_status_expires_at').on(table.status, table.expiresAt),
    uniqueIndex('uq_payments_order_id').on(table.orderId),
    uniqueIndex('uq_payments_idempotency_key').on(table.idempotencyKey),
    uniqueIndex('uq_payments_provider_ref').on(table.integrationId, table.providerRef),
    foreignKey({
      name: 'fk_payments_currency_id',
      columns: [table.currencyId],
      foreignColumns: [currencies.id],
    }),
    foreignKey({
      name: 'fk_payments_integration_id',
      columns: [table.integrationId],
      foreignColumns: [integrations.id],
    }),
    foreignKey({
      name: 'fk_payments_order_id',
      columns: [table.orderId],
      foreignColumns: [orders.id],
    }),
  ],
);
