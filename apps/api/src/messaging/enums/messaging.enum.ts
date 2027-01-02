/** The queues. The real name is the configured prefix plus this value. */
export enum QUEUE {
  NOTIFICATION = 'notification',
  INVENTORY = 'inventory',
  PAYMENT = 'payment',
  WORKFLOW = 'workflow',
}

/** The adapters that can carry messages. `MEMORY` is for tests and for running without AWS. */
export enum MESSAGE_BROKER {
  SQS = 'SQS',
  MEMORY = 'MEMORY',
}

export enum MESSAGING_TOKEN {
  BROKER = 'MESSAGING_BROKER',
}

export enum CONSUME {
  WAIT_SECONDS = 20,
  BATCH_SIZE = 10,
  PAUSE_AFTER_ERROR_MS = 2_000,
}
