export enum ORDER_STATUS {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  CANCELLED = 'CANCELLED',
}

/** What the browser asks the server's live connection for, and what the server sends back. */
export enum ORDER_UPDATE_ACTION {
  WATCH = 'watch',
}

export enum ORDER_UPDATE_MESSAGE {
  ORDER_UPDATE = 'ORDER_UPDATE',
  ERROR = 'ERROR',
}
