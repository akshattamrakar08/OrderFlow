/** Where the browser opens its WebSocket. */
export enum REALTIME_PATH {
  ORDER_UPDATES = '/ws',
}

/** What the browser may ask for. */
export enum REALTIME_ACTION {
  WATCH = 'watch',
}

/** What the server sends. */
export enum REALTIME_MESSAGE {
  ORDER_UPDATE = 'ORDER_UPDATE',
  ERROR = 'ERROR',
}

export enum REALTIME_TIMING {
  PING_INTERVAL_MS = 30_000,
  MAX_WATCHED_ORDERS = 20,
}

/** WebSocket close codes the server uses. */
export enum REALTIME_CLOSE {
  GOING_AWAY = 1001,
}
