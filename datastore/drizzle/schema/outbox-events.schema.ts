import { sql } from 'drizzle-orm';
import {
  bigint,
  datetime,
  index,
  json,
  mysqlEnum,
  mysqlTable,
  varchar,
} from 'drizzle-orm/mysql-core';
import { OUTBOX_EVENT_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';

export const outboxEvents = mysqlTable(
  'outbox_events',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    aggregateId: bigint('aggregate_id', { mode: 'number', unsigned: true }).notNull(),
    type: mysqlEnum('type', enumValues(OUTBOX_EVENT_TYPE)).notNull(),
    payload: json('payload').$type<Record<string, unknown>>().notNull(),
    traceContext: varchar('trace_context', { length: 255 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    publishedAt: datetime('published_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    index('idx_outbox_events_unpublished').on(table.publishedAt, table.id),
    index('idx_outbox_events_aggregate_id').on(table.aggregateId),
  ],
);
