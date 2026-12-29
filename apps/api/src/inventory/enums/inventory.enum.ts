export enum INVENTORY_ROUTE {
  BASE = 'inventory',
  UPDATE = 'update',
  DELETE = 'delete',
}

export enum INVENTORY_LIST_LIMIT {
  DEFAULT = 50,
  MAX = 100,
}

export enum INVENTORY_PRICE_LIMIT {
  // Minor units. Keeps the largest possible order total a safe integer.
  MAX = 100_000_000,
}

export enum INVENTORY_QUANTITY_LIMIT {
  MAX = 1_000_000,
}
