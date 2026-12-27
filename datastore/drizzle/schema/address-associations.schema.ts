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
import { ADDRESS_RESOURCE_TYPE, ADDRESS_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { addresses } from './addresses.schema';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';
import { userIdentities } from './user-identities.schema';

/**
 * Maps any kind of resource (a customer today, other kinds of user later) to an address, as
 * shipping or billing, and marks the default of each type. `resourceId` points at the table that
 * `resourceType` names, so the service checks it; it is not a foreign key.
 */
export const addressAssociations = mysqlTable(
  'address_associations',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    addressId: bigint('address_id', { mode: 'number', unsigned: true }).notNull(),
    resourceType: mysqlEnum('resource_type', enumValues(ADDRESS_RESOURCE_TYPE)).notNull(),
    resourceId: bigint('resource_id', { mode: 'number', unsigned: true }).notNull(),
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
    ...auditConstraints('address_associations', table, userIdentities.id),
    uniqueIndex('uq_address_associations_link').on(
      table.resourceType,
      table.resourceId,
      table.addressId,
      table.addressType,
      table.isLive,
    ),
    uniqueIndex('uq_address_associations_default').on(
      table.resourceType,
      table.resourceId,
      table.addressType,
      table.defaultKey,
    ),
    index('idx_address_associations_address_id').on(table.addressId),
    foreignKey({
      name: 'fk_address_associations_address_id',
      columns: [table.addressId],
      foreignColumns: [addresses.id],
    }),
  ],
);
