import type { DataAccess } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import type { DrizzleDatabase } from '../utils/transaction.util';
import { AddressAssociationsDrizzleDao } from './address-associations.dao';
import { AddressesDrizzleDao } from './addresses.dao';
import { CurrenciesDrizzleDao } from './currencies.dao';
import { CustomersDrizzleDao } from './customers.dao';
import { IntegrationCurrenciesDrizzleDao } from './integration-currencies.dao';
import { IntegrationsDrizzleDao } from './integrations.dao';
import { InventoryDrizzleDao } from './inventory.dao';
import { OrderItemsDrizzleDao } from './order-items.dao';
import { OrdersDrizzleDao } from './orders.dao';
import { NotificationTemplatesDrizzleDao } from './notification-templates.dao';
import { OutboxEventLogsDrizzleDao } from './outbox-event-logs.dao';
import { OutboxEventsDrizzleDao } from './outbox-events.dao';
import { ProcessedMessagesDrizzleDao } from './processed-messages.dao';
import { WorkflowsDrizzleDao } from './workflows.dao';
import { VerificationChallengesDrizzleDao } from './verification-challenges.dao';
import { IntegrationUserMappingsDrizzleDao } from './integration-user-mappings.dao';
import { PaymentsDrizzleDao } from './payments.dao';
import { SystemUsersDrizzleDao } from './system-users.dao';
import { UserIdentitiesDrizzleDao } from './user-identities.dao';
import { UserIdentityAssociationsDrizzleDao } from './user-identity-associations.dao';

export function createDataAccess(db: DrizzleDatabase, logger: DatabaseLogger): DataAccess {
  return {
    userIdentities: new UserIdentitiesDrizzleDao(db, logger),
    customers: new CustomersDrizzleDao(db, logger),
    userIdentityAssociations: new UserIdentityAssociationsDrizzleDao(db, logger),
    systemUsers: new SystemUsersDrizzleDao(db, logger),
    addresses: new AddressesDrizzleDao(db, logger),
    addressAssociations: new AddressAssociationsDrizzleDao(db, logger),
    inventory: new InventoryDrizzleDao(db, logger),
    orders: new OrdersDrizzleDao(db, logger),
    integrationUserMappings: new IntegrationUserMappingsDrizzleDao(db, logger),
    payments: new PaymentsDrizzleDao(db, logger),
    orderItems: new OrderItemsDrizzleDao(db, logger),
    notificationTemplates: new NotificationTemplatesDrizzleDao(db, logger),
    outboxEventLogs: new OutboxEventLogsDrizzleDao(db, logger),
    outboxEvents: new OutboxEventsDrizzleDao(db, logger),
    processedMessages: new ProcessedMessagesDrizzleDao(db, logger),
    verificationChallenges: new VerificationChallengesDrizzleDao(db, logger),
    workflows: new WorkflowsDrizzleDao(db, logger),
    integrations: new IntegrationsDrizzleDao(db, logger),
    currencies: new CurrenciesDrizzleDao(db, logger),
    integrationCurrencies: new IntegrationCurrenciesDrizzleDao(db, logger),
  };
}
