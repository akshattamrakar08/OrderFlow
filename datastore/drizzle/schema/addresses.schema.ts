import { bigint, char, mysqlTable, varchar } from 'drizzle-orm/mysql-core';
import { auditColumns, auditConstraints } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/** A postal address. Who uses it is decided by a mapping table such as `customer_address_associations`. */
export const addresses = mysqlTable(
  'addresses',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    recipientName: varchar('recipient_name', { length: 200 }).notNull(),
    phoneNumber: varchar('phone_number', { length: 16 }),
    line1: varchar('line1', { length: 200 }).notNull(),
    line2: varchar('line2', { length: 200 }),
    city: varchar('city', { length: 100 }).notNull(),
    stateRegion: varchar('state_region', { length: 100 }),
    postalCode: varchar('postal_code', { length: 20 }),
    countryCode: char('country_code', { length: 2 }).notNull(),
    ...auditColumns(),
  },
  (table) => [...auditConstraints('addresses', table, userIdentities.id)],
);
