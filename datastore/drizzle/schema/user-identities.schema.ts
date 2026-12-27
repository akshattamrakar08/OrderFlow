import { sql } from 'drizzle-orm';
import {
  bigint,
  char,
  check,
  date,
  index,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { USER_IDENTITY_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';

export const userIdentities = mysqlTable(
  'user_identities',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    cognitoSub: varchar('cognito_sub', { length: 64 }),
    email: varchar('email', { length: 254 }),
    phoneNumber: varchar('phone_number', { length: 16 }),
    fullName: varchar('full_name', { length: 200 }),
    dateOfBirth: date('date_of_birth', { mode: 'string' }),
    locale: varchar('locale', { length: 16 }),
    currencyCode: char('currency_code', { length: 3 }),
    timeZone: varchar('time_zone', { length: 64 }),
    status: mysqlEnum('status', enumValues(USER_IDENTITY_STATUS))
      .notNull()
      .default(USER_IDENTITY_STATUS.PENDING_CONFIRMATION),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('user_identities', table, table.id),
    uniqueIndex('uq_user_identities_cognito_sub').on(table.cognitoSub),
    uniqueIndex('uq_user_identities_email').on(table.email, table.isLive),
    uniqueIndex('uq_user_identities_phone_number').on(table.phoneNumber, table.isLive),
    index('idx_user_identities_status').on(table.status),
    check(
      'chk_user_identities_status_deleted',
      sql`(${table.status} = 'DELETED') = (${table.deletedAt} IS NOT NULL)`,
    ),
    check(
      'chk_user_identities_contact',
      sql`${table.cognitoSub} IS NULL OR ${table.email} IS NOT NULL OR ${table.phoneNumber} IS NOT NULL`,
    ),
  ],
);
