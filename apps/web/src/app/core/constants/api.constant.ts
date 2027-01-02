import { InjectionToken } from '@angular/core';

/** Where the API lives. Empty means the same origin as the page (the dev proxy or the web server). */
export const API_URL = new InjectionToken<string>('API_URL', {
  providedIn: 'root',
  factory: () => '',
});

export enum API_HEADER {
  IDEMPOTENCY_KEY = 'Idempotency-Key',
  ACCEPT = 'Accept',
}

export enum API_PATH {
  AUTH = '/auth',
  CUSTOMERS = '/customers',
  ADDRESSES = '/customers/me/addresses',
  INVENTORY = '/inventory',
  ORDERS = '/orders',
  PAYMENTS = '/payments',
  ORDER_UPDATES = '/ws',
}
