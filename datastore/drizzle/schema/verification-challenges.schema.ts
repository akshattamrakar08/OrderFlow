import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  datetime,
  index,
  mysqlEnum,
  mysqlTable,
  tinyint,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import {
  NOTIFICATION_CHANNEL,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
  VERIFICATION_STATUS,
} from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/** A code sent to someone to prove something (an email address, later a password reset). */
export const verificationChallenges = mysqlTable(
  'verification_challenges',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    resourceType: mysqlEnum('resource_type', enumValues(VERIFICATION_RESOURCE_TYPE)).notNull(),
    resourceId: bigint('resource_id', { mode: 'number', unsigned: true }).notNull(),
    purpose: mysqlEnum('purpose', enumValues(VERIFICATION_PURPOSE)).notNull(),
    channel: mysqlEnum('channel', enumValues(NOTIFICATION_CHANNEL)).notNull(),
    codeHash: char('code_hash', { length: 64 }).notNull(),
    status: mysqlEnum('status', enumValues(VERIFICATION_STATUS))
      .notNull()
      .default(VERIFICATION_STATUS.PENDING),
    attempts: tinyint('attempts', { unsigned: true }).notNull().default(0),
    maxAttempts: tinyint('max_attempts', { unsigned: true }).notNull(),
    sendCount: tinyint('send_count', { unsigned: true }).notNull().default(1),
    lastSentAt: datetime('last_sent_at', { mode: 'date', fsp: 3 }).notNull(),
    expiresAt: datetime('expires_at', { mode: 'date', fsp: 3 }).notNull(),
    consumedAt: datetime('consumed_at', { mode: 'date', fsp: 3 }),
    ...auditColumns(),
    archivedAt: datetime('archived_at', { mode: 'date', fsp: 3 }),
    pendingKey: tinyint('pending_key').generatedAlwaysAs(
      sql`IF(status = 'PENDING' AND deleted_at IS NULL, 1, NULL)`,
      { mode: 'virtual' },
    ),
  },
  (table) => [
    ...auditConstraints('verification_challenges', table, userIdentities.id),
    uniqueIndex('uq_verification_challenges_pending').on(
      table.resourceType,
      table.resourceId,
      table.purpose,
      table.pendingKey,
    ),
    index('idx_verification_challenges_expires_at').on(table.status, table.expiresAt),
    index('idx_verification_challenges_archived_at').on(table.archivedAt),
  ],
);
