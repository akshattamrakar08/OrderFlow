import {
  bigint,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { WORKFLOW_RESOURCE_TYPE, WORKFLOW_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/** One running or finished state machine per kind and resource (the order being paid). */
export const workflows = mysqlTable(
  'workflows',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    workflowType: mysqlEnum('workflow_type', enumValues(WORKFLOW_TYPE)).notNull(),
    resourceType: mysqlEnum('resource_type', enumValues(WORKFLOW_RESOURCE_TYPE)).notNull(),
    resourceId: bigint('resource_id', { mode: 'number', unsigned: true }).notNull(),
    state: varchar('state', { length: 40 }).notNull(),
    context: json('context').$type<Record<string, unknown>>().notNull(),
    version: int('version', { unsigned: true }).notNull().default(0),
    completedAt: datetime('completed_at', { mode: 'date', fsp: 3 }),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('workflows', table, userIdentities.id),
    uniqueIndex('uq_workflows_resource').on(
      table.workflowType,
      table.resourceType,
      table.resourceId,
      table.isLive,
    ),
    index('idx_workflows_state').on(table.workflowType, table.state),
  ],
);
