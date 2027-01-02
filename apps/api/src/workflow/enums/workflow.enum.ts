/** The steps of an order being paid. The `workflows.state` column holds one of these. */
export enum ORDER_PAYMENT_STATE {
  READY = 'READY',
  RESERVED = 'RESERVED',
  CONFIRMING = 'CONFIRMING',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
}

/** The keys of `workflows.context`: what the steps have learned so far. */
export enum WORKFLOW_CONTEXT {
  STOCK_STATUS = 'stockStatus',
  PAYMENT_STATUS = 'paymentStatus',
  RESERVED_AT = 'reservedAt',
  HOLD_EXPIRES_AT = 'holdExpiresAt',
  HOLD_EXTENDED = 'holdExtended',
  CANCEL_REASON = 'cancelReason',
}

export enum STOCK_STATUS {
  RESERVED = 'RESERVED',
  UNAVAILABLE = 'UNAVAILABLE',
  COMMITTED = 'COMMITTED',
  RELEASED = 'RELEASED',
}

export enum PAYMENT_OUTCOME {
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
}

export enum WORKFLOW_ROUTE {
  ORDERS = 'orders',
  ATTEMPT_PAYMENT = ':orderId/attempt-payment',
}

export enum WORKFLOW_TOKEN {
  WORKFLOWS = 'WORKFLOWS',
}

export enum MILLIS {
  PER_SECOND = 1_000,
}
