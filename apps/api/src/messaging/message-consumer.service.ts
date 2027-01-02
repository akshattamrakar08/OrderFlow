import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { SystemActorService } from '../users/system-actor.service';
import { CONSUME, MESSAGING_TOKEN } from './enums/messaging.enum';
import {
  MessageBroker,
  type EventMessage,
  type MessageHandler,
  type ReceivedMessage,
} from './interfaces/messaging.interface';

/**
 * Runs every registered handler against its queue. For each message it loads the outbox row the
 * message points at, then, in one transaction, records that this consumer handled the event and
 * runs the handler. The message is acknowledged only after that transaction commits. If the
 * handler throws, nothing is saved and the message is not acknowledged, so the queue delivers it
 * again and, after the configured number of tries, moves it to the dead-letter queue. A message
 * delivered twice is recognised by its `processed_messages` row and acknowledged without work.
 *
 * On shutdown it stops asking for messages and waits for the ones being handled.
 */
@Injectable()
export class MessageConsumer implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(MessageConsumer.name);
  private readonly handlers: MessageHandler[] = [];
  private readonly loops: Promise<void>[] = [];
  private readonly inFlight = new Set<Promise<boolean>>();
  private stopping = false;

  constructor(
    @Inject(MESSAGING_TOKEN.BROKER) private readonly broker: MessageBroker,
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly actors: SystemActorService,
  ) {}

  register(handler: MessageHandler): void {
    if (this.handlers.some((known) => known.consumer === handler.consumer)) {
      throw new Error(`Two handlers use the consumer name ${handler.consumer}`);
    }
    this.handlers.push(handler);
  }

  onApplicationBootstrap(): void {
    if (this.config.messaging.publishIntervalSeconds <= 0) {
      return;
    }
    for (const handler of this.handlers) {
      this.loops.push(this.loop(handler));
    }
  }

  async onApplicationShutdown(): Promise<void> {
    this.stopping = true;
    await Promise.allSettled([...this.inFlight]);
  }

  /** One receive and the handling of what came back. Returns how many messages were handled. */
  async poll(handler: MessageHandler, waitSeconds = 0): Promise<number> {
    const messages = await this.broker.receive(handler.queue, {
      maxMessages: CONSUME.BATCH_SIZE,
      waitSeconds,
    });
    let handled = 0;
    for (const message of messages) {
      if (this.stopping) {
        break;
      }
      const work = this.handle(handler, message);
      this.inFlight.add(work);
      try {
        if (await work) {
          handled++;
        }
      } finally {
        this.inFlight.delete(work);
      }
    }
    return handled;
  }

  private async loop(handler: MessageHandler): Promise<void> {
    while (!this.stopping) {
      try {
        await this.poll(handler, CONSUME.WAIT_SECONDS);
      } catch (error) {
        this.logger.error(
          `${handler.consumer} could not read ${handler.queue}: ${describe(error)}`,
        );
        await new Promise((resolve) => setTimeout(resolve, CONSUME.PAUSE_AFTER_ERROR_MS).unref());
      }
    }
  }

  private runAfterCommit(tasks: Array<() => void>): void {
    for (const task of tasks) {
      try {
        task();
      } catch (error) {
        this.logger.warn(`An after-commit task failed: ${describe(error)}`);
      }
    }
  }

  private async handle(handler: MessageHandler, message: ReceivedMessage): Promise<boolean> {
    try {
      const { eventId } = JSON.parse(message.body) as EventMessage;
      const event = await this.database.dao.outboxEvents.getById(eventId);
      if (!event) {
        this.logger.warn(`${handler.consumer}: event ${eventId} does not exist, message dropped`);
        await this.broker.ack(handler.queue, message.receipt);
        return false;
      }
      const actorId = await this.actors.getActorId(handler.component);
      const afterCommit: Array<() => void> = [];
      const first = await this.database.runInTransaction(async (transaction) => {
        const added = await this.database.dao.processedMessages.add(
          { consumer: handler.consumer, eventId, createdBy: actorId, updatedBy: actorId },
          transaction,
        );
        if (added) {
          await handler.handle(event, {
            transaction,
            actorId,
            attempt: message.receiveCount,
            afterCommit: (task) => afterCommit.push(task),
          });
        }
        return added;
      });
      this.runAfterCommit(afterCommit);
      await this.broker.ack(handler.queue, message.receipt);
      return first;
    } catch (error) {
      this.logger.error(
        `${handler.consumer} failed on delivery ${message.receiveCount}, will be delivered again: ${describe(error)}`,
      );
      return false;
    }
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
