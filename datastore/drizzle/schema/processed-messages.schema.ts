import { sql } from 'drizzle-orm';
import {
  bigint,
  datetime,
  index,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { CONSUMER } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const processedMessages = mysqlTable(
  'processed_messages',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    consumer: mysqlEnum('consumer', enumValues(CONSUMER)).notNull(),
    eventId: bigint('event_id', { mode: 'number', unsigned: true }).notNull(),
    processedAt: datetime('processed_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    ...auditColumns(),
    archivedAt: datetime('archived_at', { mode: 'date', fsp: 3 }),
  },
  (table) => [
    index('idx_processed_messages_archived_at').on(table.archivedAt),
    ...auditConstraints('processed_messages', table, userIdentities.id),
    uniqueIndex('uq_processed_messages_consumer_event').on(table.consumer, table.eventId),
  ],
);
