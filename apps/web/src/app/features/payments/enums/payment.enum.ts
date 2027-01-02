export enum PAYMENT_STATUS {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
}

/** What the payment screen is showing. */
export enum PAYMENT_VIEW {
  LOADING = 'LOADING',
  READY = 'READY',
  CONFIRMING = 'CONFIRMING',
  PAID = 'PAID',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  SOLD_OUT = 'SOLD_OUT',
  NOT_COMPLETED = 'NOT_COMPLETED',
  ERROR = 'ERROR',
}

/** What Stripe adds to the address when it sends the customer back after 3D Secure. */
/** Where the server announces a payment's status as it changes. */
export enum PAYMENT_STREAM {
  EVENTS = 'events',
}

export enum STRIPE_RETURN {
  STATUS = 'redirect_status',
}

export enum STRIPE_ELEMENT {
  PAYMENT = 'payment',
  ADDRESS = 'address',
}
