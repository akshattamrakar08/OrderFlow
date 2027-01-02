import type { addressAssociations } from '../schema/address-associations.schema';
import type { addresses } from '../schema/addresses.schema';
import type { currencies } from '../schema/currencies.schema';
import type { customers } from '../schema/customers.schema';
import type { integrationCurrencies } from '../schema/integration-currencies.schema';
import type { integrations } from '../schema/integrations.schema';
import type { inventory } from '../schema/inventory.schema';
import type { orderItems } from '../schema/order-items.schema';
import type { orders } from '../schema/orders.schema';
import type { notificationTemplates } from '../schema/notification-templates.schema';
import type { outboxEventLogs } from '../schema/outbox-event-logs.schema';
import type { outboxEvents } from '../schema/outbox-events.schema';
import type { integrationUserMappings } from '../schema/integration-user-mappings.schema';
import type { payments } from '../schema/payments.schema';
import type { processedMessages } from '../schema/processed-messages.schema';
import type { systemUsers } from '../schema/system-users.schema';
import type { userIdentities } from '../schema/user-identities.schema';
import type { userIdentityAssociations } from '../schema/user-identity-associations.schema';
import type { workflows } from '../schema/workflows.schema';
import type { verificationChallenges } from '../schema/verification-challenges.schema';

// Plain row shapes (select) and insert shapes, one pair per table.
// Apps depend on these names only; they must exist in any replacement ORM folder.

export type OrderRow = typeof orders.$inferSelect;
export type NewOrderRow = typeof orders.$inferInsert;

export type OrderItemRow = typeof orderItems.$inferSelect;
export type NewOrderItemRow = typeof orderItems.$inferInsert;

export type InventoryRow = typeof inventory.$inferSelect;
export type NewInventoryRow = typeof inventory.$inferInsert;

export type CurrencyRow = typeof currencies.$inferSelect;
export type NewCurrencyRow = typeof currencies.$inferInsert;

export type IntegrationCurrencyRow = typeof integrationCurrencies.$inferSelect;
export type NewIntegrationCurrencyRow = typeof integrationCurrencies.$inferInsert;

export type IntegrationRow = typeof integrations.$inferSelect;
export type NewIntegrationRow = typeof integrations.$inferInsert;

export type IntegrationUserMappingRow = typeof integrationUserMappings.$inferSelect;
export type NewIntegrationUserMappingRow = typeof integrationUserMappings.$inferInsert;
export type PaymentRow = typeof payments.$inferSelect;
export type NewPaymentRow = typeof payments.$inferInsert;

export type OutboxEventRow = typeof outboxEvents.$inferSelect;
export type NewOutboxEventRow = typeof outboxEvents.$inferInsert;

export type NotificationTemplateRow = typeof notificationTemplates.$inferSelect;
export type NewNotificationTemplateRow = typeof notificationTemplates.$inferInsert;

export type OutboxEventLogRow = typeof outboxEventLogs.$inferSelect;
export type NewOutboxEventLogRow = typeof outboxEventLogs.$inferInsert;

export type ProcessedMessageRow = typeof processedMessages.$inferSelect;
export type NewProcessedMessageRow = typeof processedMessages.$inferInsert;

export type CustomerRow = typeof customers.$inferSelect;
export type NewCustomerRow = typeof customers.$inferInsert;

export type UserIdentityRow = typeof userIdentities.$inferSelect;
export type NewUserIdentityRow = typeof userIdentities.$inferInsert;

export type UserIdentityAssociationRow = typeof userIdentityAssociations.$inferSelect;
export type NewUserIdentityAssociationRow = typeof userIdentityAssociations.$inferInsert;

export type SystemUserRow = typeof systemUsers.$inferSelect;
export type NewSystemUserRow = typeof systemUsers.$inferInsert;

export type AddressRow = typeof addresses.$inferSelect;
export type NewAddressRow = typeof addresses.$inferInsert;

export type AddressAssociationRow = typeof addressAssociations.$inferSelect;
export type NewAddressAssociationRow = typeof addressAssociations.$inferInsert;

export type WorkflowRow = typeof workflows.$inferSelect;
export type NewWorkflowRow = typeof workflows.$inferInsert;
export type VerificationChallengeRow = typeof verificationChallenges.$inferSelect;
export type NewVerificationChallengeRow = typeof verificationChallenges.$inferInsert;

export type Changes<NewRow> = Partial<
  Omit<
    NewRow,
    'id' | 'createdAt' | 'createdBy' | 'updatedAt' | 'updatedBy' | 'deletedAt' | 'deletedBy'
  >
>;
