import {
  bigint,
  int,
  datetime,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  varchar,
} from 'drizzle-orm/mysql-core';
import { OUTBOX_EVENT_TYPE, RESOURCE_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const outboxEvents = mysqlTable(
  'outbox_events',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    resourceType: mysqlEnum('resource_type', enumValues(RESOURCE_TYPE)).notNull(),
    resourceId: bigint('resource_id', { mode: 'number', unsigned: true }).notNull(),
    type: mysqlEnum('type', enumValues(OUTBOX_EVENT_TYPE)).notNull(),
    payload: json('payload').$type<Record<string, unknown>>().notNull(),
    traceContext: varchar('trace_context', { length: 255 }),
    attempts: int('attempts').notNull().default(0),
    publishedAt: datetime('published_at', { mode: 'date', fsp: 3 }),
    ...auditColumns(),
    archivedAt: datetime('archived_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    index('idx_outbox_events_archived_at').on(table.archivedAt),
    ...auditConstraints('outbox_events', table, userIdentities.id),
    index('idx_outbox_events_unpublished').on(table.publishedAt, table.id),
    index('idx_outbox_events_resource').on(table.resourceType, table.resourceId),
  ],
);
