import { PAYMENT_STATUS } from '../enums/payment.enum';

export const STRIPE_JS_URL = 'https://js.stripe.com/v3/';

/** How often, and for how long, the order is asked about after the payment went through. */
export const ORDER_CHECK_EVERY_MS = 1_000;
export const ORDER_CHECK_TRIES = 15;

/** After this long without a result the screen tells the customer they can leave. */
export const SLOW_AFTER_MS = 60_000;

export const CARD_BRAND_LABEL: Record<string, string> = {
  visa: 'Visa',
  mastercard: 'Mastercard',
  amex: 'American Express',
  discover: 'Discover',
  diners: 'Diners Club',
  jcb: 'JCB',
  unionpay: 'UnionPay',
};

export const PAYMENT_STATUS_LABEL: Record<PAYMENT_STATUS, string> = {
  [PAYMENT_STATUS.PENDING]: 'Awaiting payment',
  [PAYMENT_STATUS.SUCCEEDED]: 'Paid',
  [PAYMENT_STATUS.FAILED]: 'Payment failed',
  [PAYMENT_STATUS.EXPIRED]: 'Time ran out',
  [PAYMENT_STATUS.REFUND_PENDING]: 'Refunding',
  [PAYMENT_STATUS.REFUNDED]: 'Refunded',
};

/** Colours the status chip: green for paid, red for a payment that did not happen. */
export const PAYMENT_STATUS_LEVEL: Partial<Record<PAYMENT_STATUS, 'ok' | 'out'>> = {
  [PAYMENT_STATUS.SUCCEEDED]: 'ok',
  [PAYMENT_STATUS.FAILED]: 'out',
  [PAYMENT_STATUS.EXPIRED]: 'out',
};
