export enum PAYMENT_ROUTE {
  BASE = 'payments',
  ORDER = 'order',
  WEBHOOKS = 'webhooks',
  STRIPE_WEBHOOK = 'stripe',
}

export const PAYMENT_ADAPTER = 'PAYMENT_ADAPTER';

/** What the provider told us, in the system's own words. */
export enum PAYMENT_EVENT {
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  CANCELED = 'CANCELED',
  REFUNDED = 'REFUNDED',
}

export enum PAYMENT_SWEEP {
  BATCH_SIZE = 50,
  MILLIS_PER_SECOND = 1_000,
}

/** Idempotency keys sent to the provider: the same payment always sends the same key. */
export enum PAYMENT_KEY_PREFIX {
  PAYMENT = 'payment-order-',
  REFUND = 'refund-payment-',
}

/** Names of the values stored with the provider's record, to find ours from theirs. */
export enum PAYMENT_METADATA {
  PAYMENT_ID = 'paymentId',
  ORDER_ID = 'orderId',
}

export enum PAYMENT_HEADER {
  STRIPE_SIGNATURE = 'stripe-signature',
}
