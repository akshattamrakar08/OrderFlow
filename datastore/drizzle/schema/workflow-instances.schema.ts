import { sql } from 'drizzle-orm';
import {
  bigint,
  datetime,
  foreignKey,
  index,
  mysqlEnum,
  mysqlTable,
  uniqueIndex,
} from 'drizzle-orm/mysql-core';
import { WORKFLOW_STATE, WORKFLOW_STEP_STATUS } from '../../enums/database.enum';
import { enumValues } from '../utils/enum-values.util';
import { orders } from './orders.schema';

export const workflowInstances = mysqlTable(
  'workflow_instances',
  {
    id: bigint('id', { mode: 'number', unsigned: true }).autoincrement().primaryKey(),
    orderId: bigint('order_id', { mode: 'number', unsigned: true }).notNull(),
    state: mysqlEnum('state', enumValues(WORKFLOW_STATE)).notNull().default(WORKFLOW_STATE.RUNNING),
    inventoryStatus: mysqlEnum('inventory_status', enumValues(WORKFLOW_STEP_STATUS))
      .notNull()
      .default(WORKFLOW_STEP_STATUS.PENDING),
    paymentStatus: mysqlEnum('payment_status', enumValues(WORKFLOW_STEP_STATUS))
      .notNull()
      .default(WORKFLOW_STEP_STATUS.PENDING),
    createdAt: datetime('created_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
    updatedAt: datetime('updated_at', { mode: 'date', fsp: 3 })
      .notNull()
      .default(sql`CURRENT_TIMESTAMP(3)`),
  },
  (table) => [
    uniqueIndex('uq_workflow_instances_order_id').on(table.orderId),
    index('idx_workflow_instances_state_updated_at').on(table.state, table.updatedAt),
    foreignKey({
      name: 'fk_workflow_instances_order_id',
      columns: [table.orderId],
      foreignColumns: [orders.id],
    }),
  ],
);
