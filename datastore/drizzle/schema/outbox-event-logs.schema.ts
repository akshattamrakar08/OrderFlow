import {
  bigint,
  datetime,
  foreignKey,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  varchar,
} from 'drizzle-orm/mysql-core';
import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { outboxEvents } from './outbox-events.schema';
import { userIdentities } from './user-identities.schema';

/** One row per try to handle an outbox event: what was done, how it ended, how long it took. */
export const outboxEventLogs = mysqlTable(
  'outbox_event_logs',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    outboxEventId: bigint('outbox_event_id', { mode: 'number', unsigned: true }).notNull(),
    channel: mysqlEnum('channel', enumValues(NOTIFICATION_CHANNEL)),
    status: mysqlEnum('status', enumValues(EVENT_LOG_STATUS)).notNull(),
    attempt: int('attempt').notNull(),
    detail: varchar('detail', { length: 500 }),
    durationMs: int('duration_ms').notNull().default(0),
    ...auditColumns(),
    archivedAt: datetime('archived_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    ...auditConstraints('outbox_event_logs', table, userIdentities.id),
    index('idx_outbox_event_logs_event').on(table.outboxEventId, table.id),
    index('idx_outbox_event_logs_status_created_at').on(table.status, table.createdAt),
    index('idx_outbox_event_logs_archived_at').on(table.archivedAt),
    foreignKey({
      name: 'fk_outbox_event_logs_outbox_event_id',
      columns: [table.outboxEventId],
      foreignColumns: [outboxEvents.id],
    }),
  ],
);
