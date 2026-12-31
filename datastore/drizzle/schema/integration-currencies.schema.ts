import { bigint, foreignKey, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { currencies } from './currencies.schema';
import { integrations } from './integrations.schema';
import { userIdentities } from './user-identities.schema';

export const integrationCurrencies = mysqlTable(
  'integration_currencies',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    integrationId: bigint('integration_id', { mode: 'number', unsigned: true }).notNull(),
    currencyId: bigint('currency_id', { mode: 'number', unsigned: true }).notNull(),
    providerCode: varchar('provider_code', { length: 16 }).notNull(),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('integration_currencies', table, userIdentities.id),
    uniqueIndex('uq_integration_currencies_currency').on(
      table.integrationId,
      table.currencyId,
      table.isLive,
    ),
    uniqueIndex('uq_integration_currencies_provider_code').on(
      table.integrationId,
      table.providerCode,
      table.isLive,
    ),
    foreignKey({
      name: 'fk_integration_currencies_integration_id',
      columns: [table.integrationId],
      foreignColumns: [integrations.id],
    }),
    foreignKey({
      name: 'fk_integration_currencies_currency_id',
      columns: [table.currencyId],
      foreignColumns: [currencies.id],
    }),
  ],
);
