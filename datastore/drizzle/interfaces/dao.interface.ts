import type {
  ADDRESS_RESOURCE_TYPE,
  ADDRESS_TYPE,
  BEHAVIOUR_TYPE,
  CURRENCY_CODE,
  INTEGRATION_PROVIDER,
  INTEGRATION_TYPE,
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  PAYMENT_STATUS,
  SYSTEM_COMPONENT,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
} from '../../enums/database.enum';
import type {
  AddressAssociationRow,
  AddressRow,
  Changes,
  CurrencyRow,
  CustomerRow,
  IntegrationCurrencyRow,
  IntegrationRow,
  InventoryRow,
  NewAddressAssociationRow,
  NewAddressRow,
  NewCustomerRow,
  NewInventoryRow,
  NewOrderItemRow,
  NewOrderRow,
  NewIntegrationUserMappingRow,
  NewPaymentRow,
  IntegrationUserMappingRow,
  NewOutboxEventLogRow,
  NotificationTemplateRow,
  NewOutboxEventRow,
  NewProcessedMessageRow,
  NewVerificationChallengeRow,
  VerificationChallengeRow,
  OutboxEventLogRow,
  OutboxEventRow,
  NewUserIdentityAssociationRow,
  NewUserIdentityRow,
  OrderItemRow,
  OrderRow,
  PaymentRow,
  SystemUserRow,
  UserIdentityAssociationRow,
  UserIdentityRow,
} from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface UserIdentitiesDao {
  add(row: NewUserIdentityRow, transaction?: Transaction): Promise<UserIdentityRow>;
  getById(id: number, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByCognitoSub(
    cognitoSub: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  getByEmail(email: string, transaction?: Transaction): Promise<UserIdentityRow | undefined>;
  getByPhoneNumber(
    phoneNumber: string,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  update(
    id: number,
    changes: Changes<NewUserIdentityRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface CustomersDao {
  add(row: NewCustomerRow, transaction?: Transaction): Promise<CustomerRow>;
  getById(id: number, transaction?: Transaction): Promise<CustomerRow | undefined>;
  update(
    id: number,
    changes: Changes<NewCustomerRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<CustomerRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface UserIdentityAssociationsDao {
  add(
    row: NewUserIdentityAssociationRow,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow>;
  getByIdentityAndType(
    userIdentityId: number,
    resourceType: BEHAVIOUR_TYPE,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  getByResource(
    resourceType: BEHAVIOUR_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<UserIdentityAssociationRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface SystemUsersDao {
  getByComponent(
    component: SYSTEM_COMPONENT,
    transaction?: Transaction,
  ): Promise<SystemUserRow | undefined>;
  getAll(transaction?: Transaction): Promise<SystemUserRow[]>;
}

export interface AddressesDao {
  add(row: NewAddressRow, transaction?: Transaction): Promise<AddressRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<AddressRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface AddressAssociationsDao {
  add(row: NewAddressAssociationRow, transaction?: Transaction): Promise<AddressAssociationRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressAssociationRow | undefined>;
  getByResource(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressAssociationRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressAssociationRow | undefined>;
  getByAddressId(addressId: number, transaction?: Transaction): Promise<AddressAssociationRow[]>;
  updateDefaultOff(
    resourceType: ADDRESS_RESOURCE_TYPE,
    resourceId: number,
    addressType: ADDRESS_TYPE,
    actorId: number,
    transaction?: Transaction,
  ): Promise<void>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export type InventoryDetailsChanges = Partial<
  Pick<NewInventoryRow, 'sku' | 'name' | 'description' | 'unitPrice'>
>;

export interface InventoryDao {
  add(row: NewInventoryRow, transaction?: Transaction): Promise<InventoryRow>;
  getById(id: number, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getBySku(sku: string, transaction?: Transaction): Promise<InventoryRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<InventoryRow[]>;
  getAll(limit: number, offset: number, transaction?: Transaction): Promise<InventoryRow[]>;
  count(transaction?: Transaction): Promise<number>;
  update(
    id: number,
    changes: InventoryDetailsChanges,
    actorId: number,
    transaction?: Transaction,
  ): Promise<InventoryRow | undefined>;
  /** Sets the quantity and the available units in one statement; false if it would go below reserved. */
  updateQuantity(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /**
   * Moves units from available to reserved, only if the item still has the version the caller read
   * and enough available units. False means someone else changed it first: read again and retry.
   */
  reserve(
    id: number,
    quantity: number,
    expectedVersion: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Moves reserved units back to available; false if fewer than `quantity` are reserved. */
  release(
    id: number,
    quantity: number,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Turns reserved units into sold ones (they leave the stock); false if fewer are reserved. */
  sell(id: number, quantity: number, actorId: number, transaction?: Transaction): Promise<boolean>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}

export interface OrdersDao {
  add(row: NewOrderRow, transaction?: Transaction): Promise<OrderRow>;
  getById(id: number, transaction?: Transaction): Promise<OrderRow | undefined>;
  /** One user's live orders, newest first. */
  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<OrderRow[]>;
  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number>;
  /** Includes soft-deleted orders: a key is never used twice by one user. */
  getByIdempotencyKey(
    userIdentityId: number,
    idempotencyKey: string,
    transaction?: Transaction,
  ): Promise<OrderRow | undefined>;
  /** Moves the order only if it is still in one of the `from` states; false if it was not. */
  transition(
    id: number,
    from: ORDER_STATUS[],
    to: ORDER_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
}

export interface IntegrationUserMappingsDao {
  /** Fails with a duplicate-entry error if the user already has one at this provider. */
  add(
    row: NewIntegrationUserMappingRow,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow>;
  getByUser(
    userIdentityId: number,
    integrationId: number,
    transaction?: Transaction,
  ): Promise<IntegrationUserMappingRow | undefined>;
}

export interface PaymentsDao {
  add(row: NewPaymentRow, transaction?: Transaction): Promise<PaymentRow>;
  getById(id: number, transaction?: Transaction): Promise<PaymentRow | undefined>;
  getByOrderId(orderId: number, transaction?: Transaction): Promise<PaymentRow | undefined>;
  /** One user's live payments (through their orders), newest first. */
  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number>;
  getByProviderRef(
    integrationId: number,
    providerRef: string,
    transaction?: Transaction,
  ): Promise<PaymentRow | undefined>;
  /** Sets the provider's id once; false if it already has one. */
  setProviderRef(
    id: number,
    providerRef: string,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /**
   * Moves the payment only if it is still in one of the `from` states, so a repeated provider
   * event or a racing job changes it once. False if it was not in one of them.
   */
  transition(
    id: number,
    from: PAYMENT_STATUS[],
    to: PAYMENT_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Payments in this state whose hold ended by `before`, oldest first. */
  getExpired(
    status: PAYMENT_STATUS,
    before: Date,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
  getByStatus(
    status: PAYMENT_STATUS,
    limit: number,
    transaction?: Transaction,
  ): Promise<PaymentRow[]>;
}

export interface OrderItemsDao {
  addAll(rows: NewOrderItemRow[], transaction?: Transaction): Promise<void>;
  getByOrderId(orderId: number, transaction?: Transaction): Promise<OrderItemRow[]>;
}

export interface OutboxEventsDao {
  add(row: NewOutboxEventRow, transaction?: Transaction): Promise<void>;
  /** Events not handled yet, oldest first, skipping those that already failed `maxAttempts` times. */
  getPending(
    limit: number,
    maxAttempts: number,
    transaction?: Transaction,
  ): Promise<OutboxEventRow[]>;
  getById(id: number, transaction?: Transaction): Promise<OutboxEventRow | undefined>;
  /** Marks the event as put on its queues; false if another instance already did. */
  markPublished(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
  /** Removes payload keys (a one-time code) once they have been used, so they do not outlive it. */
  redactPayload(
    id: number,
    keys: readonly string[],
    actorId: number,
    transaction?: Transaction,
  ): Promise<void>;
  recordFailure(id: number, actorId: number, transaction?: Transaction): Promise<void>;
}

export interface ProcessedMessagesDao {
  /** Records that a consumer handled an event. False if it already had: the message is a repeat. */
  add(row: NewProcessedMessageRow, transaction?: Transaction): Promise<boolean>;
}

export interface NotificationTemplatesDao {
  /**
   * The live templates for an event, one per channel. For `ORDER_CANCELLED` pass the reason: each
   * reason has its own template. Empty when the event tells the customer nothing.
   */
  getForEvent(
    eventType: OUTBOX_EVENT_TYPE,
    cancelReason?: ORDER_CANCEL_REASON,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]>;
  /** The shared parts a channel's templates include (the layout's header, footer, button). */
  getParts(
    channel: NOTIFICATION_CHANNEL,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]>;
}

export interface OutboxEventLogsDao {
  add(row: NewOutboxEventLogRow, transaction?: Transaction): Promise<void>;
  /** Every try for one event, oldest first: what happened to it. */
  getByEvent(outboxEventId: number, transaction?: Transaction): Promise<OutboxEventLogRow[]>;
}

export interface VerificationChallengesDao {
  add(
    row: NewVerificationChallengeRow,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow>;
  /** The newest challenge for this resource and purpose, whatever its state. */
  getLatest(
    resourceType: VERIFICATION_RESOURCE_TYPE,
    resourceId: number,
    purpose: VERIFICATION_PURPOSE,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow | undefined>;
  /** Changes a challenge that is still PENDING; false if it is not (already used, locked, replaced). */
  update(
    id: number,
    changes: Changes<NewVerificationChallengeRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Counts one wrong guess and returns how many there are now; the count cannot be lost to a race. */
  updateAttempts(id: number, actorId: number, transaction?: Transaction): Promise<number>;
}

export interface IntegrationsDao {
  /** The live integration for this provider, with its settings; undefined if none is configured. */
  getByProvider(
    type: INTEGRATION_TYPE,
    provider: INTEGRATION_PROVIDER,
    transaction?: Transaction,
  ): Promise<IntegrationRow | undefined>;
}

export interface CurrenciesDao {
  getByCode(code: CURRENCY_CODE, transaction?: Transaction): Promise<CurrencyRow | undefined>;
  getById(id: number, transaction?: Transaction): Promise<CurrencyRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<CurrencyRow[]>;
}

export interface IntegrationCurrenciesDao {
  /** How the provider writes this currency (`providerCode`); undefined if it does not take it. */
  getByCurrency(
    integrationId: number,
    currencyId: number,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined>;
  /** The system currency for a code the provider sent, for example a webhook. */
  getByProviderCode(
    integrationId: number,
    providerCode: string,
    transaction?: Transaction,
  ): Promise<IntegrationCurrencyRow | undefined>;
}

export interface DataAccess {
  readonly userIdentities: UserIdentitiesDao;
  readonly customers: CustomersDao;
  readonly userIdentityAssociations: UserIdentityAssociationsDao;
  readonly systemUsers: SystemUsersDao;
  readonly addresses: AddressesDao;
  readonly addressAssociations: AddressAssociationsDao;
  readonly inventory: InventoryDao;
  readonly orders: OrdersDao;
  readonly integrationUserMappings: IntegrationUserMappingsDao;
  readonly payments: PaymentsDao;
  readonly orderItems: OrderItemsDao;
  readonly outboxEvents: OutboxEventsDao;
  readonly processedMessages: ProcessedMessagesDao;
  readonly outboxEventLogs: OutboxEventLogsDao;
  readonly verificationChallenges: VerificationChallengesDao;
  readonly notificationTemplates: NotificationTemplatesDao;
  readonly integrations: IntegrationsDao;
  readonly currencies: CurrenciesDao;
  readonly integrationCurrencies: IntegrationCurrenciesDao;
}
