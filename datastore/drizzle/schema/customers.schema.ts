import { sql } from 'drizzle-orm';
import {
  bigint,
  check,
  datetime,
  index,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { CUSTOMER_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';

export const customers = mysqlTable(
  'customers',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    cognitoSub: varchar('cognito_sub', { length: 64 }).notNull(),
    email: varchar('email', { length: 254 }),
    phoneNumber: varchar('phone_number', { length: 16 }),
    fullName: varchar('full_name', { length: 200 }),
    status: mysqlEnum('status', enumValues(CUSTOMER_STATUS))
      .notNull()
      .default(CUSTOMER_STATUS.PENDING_CONFIRMATION),
    deletedAt: datetime('deleted_at', { mode: 'date', fsp: 3 }),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex('uq_customers_cognito_sub').on(table.cognitoSub),
    uniqueIndex('uq_customers_email').on(table.email),
    uniqueIndex('uq_customers_phone_number').on(table.phoneNumber),
    index('idx_customers_status').on(table.status),
    check(
      'chk_customers_contact',
      sql`${table.status} = 'DELETED' OR ${table.email} IS NOT NULL OR ${table.phoneNumber} IS NOT NULL`,
    ),
  ],
);
