import { bigint, foreignKey, mysqlEnum, mysqlTable, uniqueIndex } from 'drizzle-orm/mysql-core';
import { BEHAVIOUR_TYPE } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { userIdentities } from './user-identities.schema';
import { auditColumns, auditConstraints, liveColumn } from './audit-columns';

/** Links an identity to a resource of each type (a customer profile today). `resourceId` is checked by the service. */
export const userIdentityAssociations = mysqlTable(
  'user_identity_associations',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    userIdentityId: bigint('user_identity_id', { mode: 'number', unsigned: true }).notNull(),
    resourceType: mysqlEnum('resource_type', enumValues(BEHAVIOUR_TYPE)).notNull(),
    resourceId: bigint('resource_id', { mode: 'number', unsigned: true }).notNull(),
    ...auditColumns(),
    isLive: liveColumn(),
  },
  (table) => [
    ...auditConstraints('user_identity_associations', table, userIdentities.id),
    uniqueIndex('uq_user_identity_associations_identity_resource_type').on(
      table.userIdentityId,
      table.resourceType,
      table.isLive,
    ),
    uniqueIndex('uq_user_identity_associations_resource').on(
      table.resourceType,
      table.resourceId,
      table.isLive,
    ),
    foreignKey({
      name: 'fk_user_identity_associations_identity_id',
      columns: [table.userIdentityId],
      foreignColumns: [userIdentities.id],
    }),
  ],
);
