import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow } from '@datastore';
import { SYSTEM_COMPONENT } from '@datastore';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { MESSAGING_TOKEN } from '../messaging/enums/messaging.enum';
import { MessageBroker, type EventMessage } from '../messaging/interfaces/messaging.interface';
import { SystemActorService } from '../users/system-actor.service';
import { EVENT_DELAYS, EVENT_ROUTES } from './event-routes';
import { OUTBOX_POLL } from './outbox.enum';

/**
 * Moves events from the outbox table to the queues, oldest first. The message holds only a
 * pointer to the row (see `EventMessage`). An event counts as published when every queue on its
 * route has accepted it; if one refuses, the failure is counted and the event is tried again on
 * the next round, up to a limit, and then left in the table for a person to look at. A queue that
 * already got the event may get it twice: consumers ignore repeats.
 */
@Injectable()
export class OutboxPublisher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxPublisher.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    @Inject(MESSAGING_TOKEN.BROKER) private readonly broker: MessageBroker,
    private readonly actors: SystemActorService,
  ) {}

  onApplicationBootstrap(): void {
    const seconds = this.config.messaging.publishIntervalSeconds;
    if (seconds > 0) {
      this.timer = setInterval(() => void this.publish(), seconds * OUTBOX_POLL.MILLIS_PER_SECOND);
      this.timer.unref();
    }
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async publish(): Promise<number> {
    if (this.running) {
      return 0;
    }
    this.running = true;
    let published = 0;
    try {
      const actorId = await this.actors.getActorId(SYSTEM_COMPONENT.OUTBOX_PUBLISHER);
      const pending = await this.database.dao.outboxEvents.getPending(
        OUTBOX_POLL.BATCH_SIZE,
        OUTBOX_POLL.MAX_ATTEMPTS,
      );
      for (const event of pending) {
        if (await this.send(event, actorId)) {
          published++;
        }
      }
    } catch (error) {
      this.logger.error(`Outbox round failed: ${describe(error)}`);
    } finally {
      this.running = false;
    }
    return published;
  }

  private async send(event: OutboxEventRow, actorId: number): Promise<boolean> {
    const { outboxEvents } = this.database.dao;
    const message: EventMessage = {
      eventId: event.id,
      type: event.type,
      resourceType: event.resourceType,
      resourceId: event.resourceId,
    };
    try {
      for (const queue of EVENT_ROUTES[event.type]) {
        await this.broker.send(queue, JSON.stringify(message), {
          delaySeconds: Math.min(
            EVENT_DELAYS[event.type]?.(event.payload) ?? 0,
            OUTBOX_POLL.MAX_DELAY_SECONDS,
          ),
        });
      }
      await outboxEvents.markPublished(event.id, actorId);
      return true;
    } catch (error) {
      await outboxEvents.recordFailure(event.id, actorId);
      this.logger.error(`Event ${event.id} (${event.type}) not published: ${describe(error)}`);
      return false;
    }
  }
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
