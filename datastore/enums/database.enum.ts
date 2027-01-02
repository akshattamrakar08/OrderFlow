// Enums mirroring MySQL ENUM columns. Keep values in sync with datastore/schema/changes/*.changelog.sql.

export enum ORDER_STATUS {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
}

export enum PAYMENT_STATUS {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
}

export enum OUTBOX_EVENT_TYPE {
  ORDER_CREATED = 'ORDER_CREATED',
  INVENTORY_RESERVED = 'INVENTORY_RESERVED',
  INVENTORY_RESERVATION_FAILED = 'INVENTORY_RESERVATION_FAILED',
  PAYMENT_INITIATED = 'PAYMENT_INITIATED',
  PAYMENT_SUCCEEDED = 'PAYMENT_SUCCEEDED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  PAYMENT_EXPIRED = 'PAYMENT_EXPIRED',
  PAYMENT_REFUNDED = 'PAYMENT_REFUNDED',
  ORDER_CONFIRMED = 'ORDER_CONFIRMED',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
  USER_REGISTERED = 'USER_REGISTERED',
  USER_VERIFICATION_REQUESTED = 'USER_VERIFICATION_REQUESTED',
  USER_CONFIRMED = 'USER_CONFIRMED',
  INVENTORY_COMMIT_REQUESTED = 'INVENTORY_COMMIT_REQUESTED',
  INVENTORY_RELEASE_REQUESTED = 'INVENTORY_RELEASE_REQUESTED',
  INVENTORY_COMMITTED = 'INVENTORY_COMMITTED',
  INVENTORY_RELEASED = 'INVENTORY_RELEASED',
  PAYMENT_ACTION_REQUIRED = 'PAYMENT_ACTION_REQUIRED',
  PAYMENT_CANCEL_REQUESTED = 'PAYMENT_CANCEL_REQUESTED',
  PAYMENT_REFUND_REQUESTED = 'PAYMENT_REFUND_REQUESTED',
  STOCK_HOLD_CHECK = 'STOCK_HOLD_CHECK',
}

/** What an outbox event or a verification is about: the kind of thing its `resource_id` points to. */
export enum RESOURCE_TYPE {
  ORDER = 'ORDER',
  USER_IDENTITY = 'USER_IDENTITY',
}

/** What a code can verify. Only users for now; an order or a payment is a new value here and in the column. */
export enum VERIFICATION_RESOURCE_TYPE {
  USER_IDENTITY = 'USER_IDENTITY',
}

/** Why a code was sent. Each new reason (a password reset, a new email) is a value here and in the column. */
export enum VERIFICATION_PURPOSE {
  EMAIL_CONFIRMATION = 'EMAIL_CONFIRMATION',
}

export enum VERIFICATION_STATUS {
  PENDING = 'PENDING',
  VERIFIED = 'VERIFIED',
  EXPIRED = 'EXPIRED',
  SUPERSEDED = 'SUPERSEDED',
  LOCKED = 'LOCKED',
}

/** Why an order was cancelled, carried in the `ORDER_CANCELLED` event so the email can say it. */
export enum ORDER_CANCEL_REASON {
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  PAYMENT_EXPIRED = 'PAYMENT_EXPIRED',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
  HOLD_EXPIRED = 'HOLD_EXPIRED',
}

/** The ways an event can reach a customer. Each is a channel adapter in the notifications module. */
export enum NOTIFICATION_CHANNEL {
  EMAIL = 'EMAIL',
}

/** How one try to handle an outbox event ended. */
export enum EVENT_LOG_STATUS {
  SENT = 'SENT',
  SKIPPED = 'SKIPPED',
  FAILED = 'FAILED',
}

export enum CONSUMER {
  INVENTORY_WORKER = 'INVENTORY_WORKER',
  PAYMENT_WORKER = 'PAYMENT_WORKER',
  WORKFLOW_WORKER = 'WORKFLOW_WORKER',
  NOTIFICATION_WORKER = 'NOTIFICATION_WORKER',
}

/** Currencies the system knows by name. The `currencies` table holds the details. */
export enum CURRENCY_CODE {
  INR = 'INR',
}

/** What an integration is for. */
export enum INTEGRATION_TYPE {
  PAYMENT = 'PAYMENT',
}

/** The external services the system can talk to. Add a value, here and in the column, per new provider. */
export enum INTEGRATION_PROVIDER {
  STRIPE = 'STRIPE',
}

export enum ADDRESS_TYPE {
  SHIPPING = 'SHIPPING',
  BILLING = 'BILLING',
}

export enum SYSTEM_COMPONENT {
  MIGRATION = 'MIGRATION',
  API = 'API',
  OUTBOX_PUBLISHER = 'OUTBOX_PUBLISHER',
  INVENTORY_WORKER = 'INVENTORY_WORKER',
  PAYMENT_WORKER = 'PAYMENT_WORKER',
  WORKFLOW_WORKER = 'WORKFLOW_WORKER',
  NOTIFICATION_WORKER = 'NOTIFICATION_WORKER',
}

export enum USER_IDENTITY_STATUS {
  PENDING_CONFIRMATION = 'PENDING_CONFIRMATION',
  ACTIVE = 'ACTIVE',
  DISABLED = 'DISABLED',
  DELETED = 'DELETED',
}

/** What kind of user an identity is. Each one has its own profile table: `customers`, `system_users`. */
export enum BEHAVIOUR_TYPE {
  CUSTOMER = 'CUSTOMER',
  SYSTEM = 'SYSTEM',
}

/** What can own an address. Add a value, here and in the column, for each new kind of user. */
export enum ADDRESS_RESOURCE_TYPE {
  CUSTOMER = 'CUSTOMER',
}

export enum CUSTOMER_STATUS {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  DELETED = 'DELETED',
}

/** The kinds of workflow the `workflows` table can hold. A new kind is a new value here and in the column. */
export enum WORKFLOW_TYPE {
  ORDER_PAYMENT = 'ORDER_PAYMENT',
}

/** What a workflow is about; the kind of thing its `resource_id` points to. */
export enum WORKFLOW_RESOURCE_TYPE {
  ORDER = 'ORDER',
}
