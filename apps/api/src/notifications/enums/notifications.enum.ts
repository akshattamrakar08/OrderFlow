/** Why nothing was sent, written to the event log. */
export enum SKIP_REASON {
  NO_TEMPLATE = 'NO_TEMPLATE',
  NO_CODE = 'NO_CODE',
  NO_HANDLER = 'NO_HANDLER',
  NO_ORDER = 'NO_ORDER',
  NO_RECIPIENT = 'NO_RECIPIENT',
  NO_ADDRESS = 'NO_ADDRESS',
  OPTED_OUT = 'OPTED_OUT',
  ALREADY_SENT = 'ALREADY_SENT',
}

export enum OUTBOX_POLL {
  BATCH_SIZE = 20,
  MAX_ATTEMPTS = 5,
  MILLIS_PER_SECOND = 1_000,
}

/** Where the links in a notification lead, on the web app. */
export enum WEB_PATH {
  ORDERS = '/orders',
  PAY = 'pay',
  NEW_ORDER = '/orders/new',
  HOME = '/',
}

/** What a notification is about; a channel words each kind its own way. */
export enum NOTIFICATION_SUBJECT {
  ORDER = 'ORDER',
  ACCOUNT = 'ACCOUNT',
}

export const NOTIFICATION_CHANNELS = 'NOTIFICATION_CHANNELS';
export const NOTIFICATION_HANDLERS = 'NOTIFICATION_HANDLERS';

export const MAX_DETAIL_LENGTH = 500;
