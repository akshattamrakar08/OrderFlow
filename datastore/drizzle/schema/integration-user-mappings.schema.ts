import { bigint, foreignKey, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { integrations } from './integrations.schema';
import { userIdentities } from './user-identities.schema';

export const integrationUserMappings = mysqlTable(
  'integration_user_mappings',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    userIdentityId: bigint('user_identity_id', { mode: 'number', unsigned: true }).notNull(),
    integrationId: bigint('integration_id', { mode: 'number', unsigned: true }).notNull(),
    providerRef: varchar('provider_ref', { length: 255 }).notNull(),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('integration_user_mappings', table, userIdentities.id),
    uniqueIndex('uq_integration_user_mappings_user').on(
      table.userIdentityId,
      table.integrationId,
      table.isLive,
    ),
    uniqueIndex('uq_integration_user_mappings_provider_ref').on(
      table.integrationId,
      table.providerRef,
      table.isLive,
    ),
    foreignKey({
      name: 'fk_integration_user_mappings_user_identity_id',
      columns: [table.userIdentityId],
      foreignColumns: [userIdentities.id],
    }),
    foreignKey({
      name: 'fk_integration_user_mappings_integration_id',
      columns: [table.integrationId],
      foreignColumns: [integrations.id],
    }),
  ],
);
