import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  foreignKey,
  index,
  mysqlEnum,
  mysqlTable,
  tinyint,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { ADDRESS_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { addresses } from './addresses.schema';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { customers } from './customers.schema';
import { userIdentities } from './user-identities.schema';

/** Maps a customer to an address, as shipping or billing, and marks the default of each type. */
export const customerAddressAssociations = mysqlTable(
  'customer_address_associations',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    customerId: bigint('customer_id', { mode: 'number', unsigned: true }).notNull(),
    addressId: bigint('address_id', { mode: 'number', unsigned: true }).notNull(),
    addressType: mysqlEnum('address_type', enumValues(ADDRESS_TYPE)).notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    ...auditColumns(),
    isLive: liveColumn(),
    defaultKey: tinyint('default_key').generatedAlwaysAs(
      sql`IF(is_default = 1 AND deleted_at IS NULL, 1, NULL)`,
      { mode: 'virtual' },
    ),
  },
  (table) => [
    ...auditConstraints('customer_address_associations', table, userIdentities.id),
    uniqueIndex('uq_customer_address_associations_link').on(
      table.customerId,
      table.addressId,
      table.addressType,
      table.isLive,
    ),
    uniqueIndex('uq_customer_address_associations_default').on(
      table.customerId,
      table.addressType,
      table.defaultKey,
    ),
    index('idx_customer_address_associations_address_id').on(table.addressId),
    foreignKey({
      name: 'fk_customer_address_associations_customer_id',
      columns: [table.customerId],
      foreignColumns: [customers.id],
    }),
    foreignKey({
      name: 'fk_customer_address_associations_address_id',
      columns: [table.addressId],
      foreignColumns: [addresses.id],
    }),
  ],
);
