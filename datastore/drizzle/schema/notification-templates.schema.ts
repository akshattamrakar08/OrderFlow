import { sql } from 'drizzle-orm';
import {
  bigint,
  index,
  mediumtext,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import {
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/** What each channel says for each event, written in EJS and kept in the table, not in code. */
export const notificationTemplates = mysqlTable(
  'notification_templates',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    channel: mysqlEnum('channel', enumValues(NOTIFICATION_CHANNEL)).notNull(),
    eventType: mysqlEnum('event_type', enumValues(OUTBOX_EVENT_TYPE)),
    cancelReason: mysqlEnum('cancel_reason', enumValues(ORDER_CANCEL_REASON)),
    code: varchar('code', { length: 64 }).notNull(),
    subject: varchar('subject', { length: 255 }),
    heading: varchar('heading', { length: 255 }),
    preheader: varchar('preheader', { length: 255 }),
    body: mediumtext('body').notNull(),
    ...auditColumns(),
    isLive: liveColumn(),
    cancelKey: varchar('cancel_key', { length: 32 }).generatedAlwaysAs(
      sql`IFNULL(cancel_reason, '')`,
      { mode: 'virtual' },
    ),
  },
  (table) => [
    ...auditConstraints('notification_templates', table, userIdentities.id),
    uniqueIndex('uq_notification_templates_code').on(table.channel, table.code, table.isLive),
    uniqueIndex('uq_notification_templates_event').on(
      table.channel,
      table.eventType,
      table.cancelKey,
      table.isLive,
    ),
    index('idx_notification_templates_event_type').on(table.eventType),
  ],
);
