import { randomUUID } from 'node:crypto';
import type { QUEUE } from '../enums/messaging.enum';
import {
  MessageBroker,
  type ReceiveOptions,
  type ReceivedMessage,
  type SendOptions,
} from '../interfaces/messaging.interface';

interface Stored {
  receipt: string;
  body: string;
  receiveCount: number;
  visibleAt: number;
}

const MILLIS_PER_SECOND = 1_000;

/** Keeps messages in the process. For tests, and for running the API without AWS. */
export class InMemoryMessageBroker extends MessageBroker {
  private readonly queues = new Map<QUEUE, Stored[]>();

  constructor(
    private readonly visibilityTimeoutSeconds = 30,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  send(queue: QUEUE, body: string, options: SendOptions = {}): Promise<void> {
    this.list(queue).push({
      receipt: randomUUID(),
      body,
      receiveCount: 0,
      visibleAt: this.now() + (options.delaySeconds ?? 0) * MILLIS_PER_SECOND,
    });
    return Promise.resolve();
  }

  receive(queue: QUEUE, options: ReceiveOptions): Promise<ReceivedMessage[]> {
    const now = this.now();
    const received = this.list(queue)
      .filter((message) => message.visibleAt <= now)
      .slice(0, options.maxMessages);
    for (const message of received) {
      message.receiveCount++;
      message.visibleAt = now + this.visibilityTimeoutSeconds * MILLIS_PER_SECOND;
      message.receipt = randomUUID();
    }
    return Promise.resolve(
      received.map(({ receipt, body, receiveCount }) => ({ receipt, body, receiveCount })),
    );
  }

  ack(queue: QUEUE, receipt: string): Promise<void> {
    this.queues.set(
      queue,
      this.list(queue).filter((message) => message.receipt !== receipt),
    );
    return Promise.resolve();
  }

  /** Messages still on the queue, waiting or in flight. */
  size(queue: QUEUE): number {
    return this.list(queue).length;
  }

  /** Makes every message deliverable again, as if its visibility timeout had passed. */
  releaseAll(queue: QUEUE): void {
    for (const message of this.list(queue)) {
      message.visibleAt = 0;
    }
  }

  private list(queue: QUEUE): Stored[] {
    let list = this.queues.get(queue);
    if (!list) {
      list = [];
      this.queues.set(queue, list);
    }
    return list;
  }
}
