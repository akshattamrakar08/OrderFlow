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
  PAYMENT_SUCCEEDED = 'PAYMENT_SUCCEEDED',
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  ORDER_CONFIRMED = 'ORDER_CONFIRMED',
  ORDER_CANCELLED = 'ORDER_CANCELLED',
}

export enum CONSUMER {
  INVENTORY_WORKER = 'INVENTORY_WORKER',
  PAYMENT_WORKER = 'PAYMENT_WORKER',
  WORKFLOW_WORKER = 'WORKFLOW_WORKER',
}

export enum WORKFLOW_STATE {
  RUNNING = 'RUNNING',
  COMPENSATING = 'COMPENSATING',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
}

export enum WORKFLOW_STEP_STATUS {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  COMPENSATED = 'COMPENSATED',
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
