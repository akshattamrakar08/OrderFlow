export enum ORDER_ROUTE {
  BASE = 'orders',
}

export enum ORDER_LIST_LIMIT {
  DEFAULT = 20,
  MAX = 100,
}

export enum ORDER_LIMIT {
  MAX_ITEMS = 50,
  MAX_QUANTITY = 1_000,
  MAX_IDEMPOTENCY_KEY_LENGTH = 128,
}
