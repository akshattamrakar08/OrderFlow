import type { customers } from '../schema/customers.schema';
import type { inventory } from '../schema/inventory.schema';
import type { orderItems } from '../schema/order-items.schema';
import type { orders } from '../schema/orders.schema';
import type { outboxEvents } from '../schema/outbox-events.schema';
import type { payments } from '../schema/payments.schema';
import type { processedMessages } from '../schema/processed-messages.schema';
import type { workflowInstances } from '../schema/workflow-instances.schema';

// Plain row shapes (select) and insert shapes, one pair per table.
// Apps depend on these names only; they must exist in any replacement ORM folder.

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;

export type OrderItemRow = typeof orderItems.$inferSelect;
export type NewOrderItemRow = typeof orderItems.$inferInsert;

export type InventoryRow = typeof inventory.$inferSelect;
export type NewInventoryRow = typeof inventory.$inferInsert;

export type PaymentRow = typeof payments.$inferSelect;
export type NewPaymentRow = typeof payments.$inferInsert;

export type OutboxEventRow = typeof outboxEvents.$inferSelect;
export type NewOutboxEventRow = typeof outboxEvents.$inferInsert;

export type ProcessedMessageRow = typeof processedMessages.$inferSelect;
export type NewProcessedMessageRow = typeof processedMessages.$inferInsert;

export type WorkflowInstanceRow = typeof workflowInstances.$inferSelect;
export type NewWorkflowInstanceRow = typeof workflowInstances.$inferInsert;

export type CustomerRow = typeof customers.$inferSelect;
export type NewCustomerRow = typeof customers.$inferInsert;
