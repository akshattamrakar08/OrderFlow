import type {
  CONSUMER,
  OUTBOX_EVENT_TYPE,
  OutboxEventRow,
  RESOURCE_TYPE,
  SYSTEM_COMPONENT,
  Transaction,
} from '@datastore';
import type { QUEUE } from '../enums/messaging.enum';

/**
 * What travels on a queue: a pointer to the outbox row, never its payload. A one-time code or an
 * address stays in the database and does not end up in a queue or a dead-letter queue.
 */
export interface EventMessage {
  eventId: number;
  type: OUTBOX_EVENT_TYPE;
  resourceType: RESOURCE_TYPE;
  resourceId: number;
}

export interface SendOptions {
  /** Hide the message from consumers for this long, e.g. a hold that expires. */
  delaySeconds?: number;
}

export interface ReceiveOptions {
  maxMessages: number;
  waitSeconds: number;
}

export interface ReceivedMessage {
  /** Proves this delivery; needed to acknowledge it. */
  receipt: string;
  body: string;
  /** 1 on the first delivery, more when the message came back. */
  receiveCount: number;
}

/**
 * One way of carrying messages. The rest of the system talks to this and never to SQS, so a
 * different broker is a new class and an entry in `MESSAGE_BROKER`.
 */
export abstract class MessageBroker {
  abstract send(queue: QUEUE, body: string, options?: SendOptions): Promise<void>;
  abstract receive(queue: QUEUE, options: ReceiveOptions): Promise<ReceivedMessage[]>;
  /** Removes the message. Until then it comes back after its visibility timeout. */
  abstract ack(queue: QUEUE, receipt: string): Promise<void>;
}

export interface HandlerContext {
  transaction: Transaction;
  /** The system identity rows written by the handler are recorded under. */
  actorId: number;
  /** How many times this message has been delivered; 1 the first time. */
  attempt: number;
  /** Runs once the transaction has committed, for example to tell a waiting browser what changed. */
  afterCommit(task: () => void): void;
}

/**
 * Work for one queue. `handle` runs in the same transaction as the `processed_messages` row, so
 * either both are saved or neither, and a message delivered twice does its work once.
 */
export interface MessageHandler {
  readonly queue: QUEUE;
  readonly consumer: CONSUMER;
  readonly component: SYSTEM_COMPONENT;
  handle(event: OutboxEventRow, context: HandlerContext): Promise<void>;
}
