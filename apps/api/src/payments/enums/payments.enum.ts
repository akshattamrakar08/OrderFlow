import { OUTBOX_EVENT_TYPE, PAYMENT_STATUS } from '@datastore';

export enum PAYMENT_ROUTE {
  BASE = 'payments',
  ORDER = 'order',
  METHODS = 'methods',
  EVENTS = 'events',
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
  ACTION_REQUIRED = 'ACTION_REQUIRED',
}

export enum PAYMENT_LIST_LIMIT {
  DEFAULT = 20,
  MAX = 100,
}

/** How long a payment can be paid. The stock hold is separate and much shorter (see the workflow). */
export enum PAYMENT_WINDOW {
  VALID_HOURS = 24,
  MILLIS_PER_HOUR = 3_600_000,
}

/** Idempotency keys sent to the provider: the same payment always sends the same key. */
export enum PAYMENT_KEY_PREFIX {
  PAYMENT = 'payment-order-',
  REFUND = 'refund-payment-',
  CUSTOMER = 'customer-user-',
}

/** Names of the values stored with the provider's record, to find ours from theirs. */
export enum PAYMENT_METADATA {
  PAYMENT_ID = 'paymentId',
  ORDER_ID = 'orderId',
  USER_IDENTITY_ID = 'userIdentityId',
}

export enum PAYMENT_HEADER {
  STRIPE_SIGNATURE = 'stripe-signature',
}

export interface PaymentOutcome {
  /** The payment may move only from these states. */
  from: PAYMENT_STATUS[];
  /** Where it goes; none when the notification changes nothing, only tells. */
  to?: PAYMENT_STATUS;
  /** Written to the outbox in the same transaction when the payment moved. */
  event?: OUTBOX_EVENT_TYPE;
}

/**
 * What each notification from the provider does. A cancellation is ours (the workflow asked for
 * it), so it ends the payment quietly: the order was already cancelled and said so.
 */
export const PAYMENT_OUTCOMES: Record<PAYMENT_EVENT, PaymentOutcome> = {
  [PAYMENT_EVENT.SUCCEEDED]: {
    from: [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.FAILED, PAYMENT_STATUS.EXPIRED],
    to: PAYMENT_STATUS.SUCCEEDED,
    event: OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
  },
  [PAYMENT_EVENT.FAILED]: {
    from: [PAYMENT_STATUS.PENDING],
    to: PAYMENT_STATUS.FAILED,
    event: OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
  },
  [PAYMENT_EVENT.CANCELED]: { from: [PAYMENT_STATUS.PENDING], to: PAYMENT_STATUS.EXPIRED },
  [PAYMENT_EVENT.REFUNDED]: {
    from: [PAYMENT_STATUS.REFUND_PENDING, PAYMENT_STATUS.SUCCEEDED],
    to: PAYMENT_STATUS.REFUNDED,
    event: OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED,
  },
  [PAYMENT_EVENT.ACTION_REQUIRED]: {
    from: [],
    event: OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED,
  },
};
