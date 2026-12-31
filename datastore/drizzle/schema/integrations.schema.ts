import { bigint, json, mysqlEnum, mysqlTable, uniqueIndex, varchar } from 'drizzle-orm/mysql-core';
import { INTEGRATION_PROVIDER, INTEGRATION_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const integrations = mysqlTable(
  'integrations',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    type: mysqlEnum('type', enumValues(INTEGRATION_TYPE)).notNull(),
    provider: mysqlEnum('provider', enumValues(INTEGRATION_PROVIDER)).notNull(),
    name: varchar('name', { length: 100 }).notNull(),
    config: json('config').$type<Record<string, unknown>>().notNull(),
    secretEnvVars: json('secret_env_vars').$type<Record<string, string>>().notNull(),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('integrations', table, userIdentities.id),
    uniqueIndex('uq_integrations_type_provider').on(table.type, table.provider, table.isLive),
  ],
);
