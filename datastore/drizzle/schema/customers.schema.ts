import { sql } from 'drizzle-orm';
import { bigint, boolean, check, index, mysqlEnum, mysqlTable } from 'drizzle-orm/mysql-core';
import { CUSTOMER_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

export const customers = mysqlTable(
  'customers',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    status: mysqlEnum('status', enumValues(CUSTOMER_STATUS))
      .notNull()
      .default(CUSTOMER_STATUS.ACTIVE),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(false),
    notifyByEmail: boolean('notify_by_email').notNull().default(true),
    notifyBySms: boolean('notify_by_sms').notNull().default(false),
    ...auditColumns(),
  },
  (table) => [
    ...auditConstraints('customers', table, userIdentities.id),
    index('idx_customers_status').on(table.status),
    check(
      'chk_customers_status_deleted',
      sql`(${table.status} = 'DELETED') = (${table.deletedAt} IS NOT NULL)`,
    ),
  ],
);
