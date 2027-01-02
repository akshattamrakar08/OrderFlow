import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow } from '@datastore';
import { EVENT_LOG_STATUS, SYSTEM_COMPONENT } from '@datastore';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { SystemActorService } from '../users/system-actor.service';
import { safeDetail } from './delivery-detail.util';
import { OUTBOX_POLL } from './enums/notifications.enum';
import type { DeliveryReport } from './interfaces/notifications.interface';
import { NotificationsService } from './notifications.service';

/**
 * Reads the outbox and hands each event to the notifications, oldest first. Every try is written
 * to `outbox_event_logs` (what was sent on which channel, or why not, or the error), so what
 * happened to an event can always be looked up. An event is marked handled only when no channel
 * failed; otherwise it is tried again on the next round, up to a limit, and then left in the table
 * for a person to look at. It does nothing until a channel is set up, so events wait, not vanish.
 */
@Injectable()
export class OutboxPublisher implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxPublisher.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly notifications: NotificationsService,
    private readonly actors: SystemActorService,
  ) {}

  onApplicationBootstrap(): void {
    const { pollIntervalSeconds, email } = this.config.notifications;
    if (!email) {
      this.logger.warn('No email account is set: events stay in the outbox and no email is sent');
      return;
    }
    if (pollIntervalSeconds > 0) {
      this.timer = setInterval(
        () => void this.publish(),
        pollIntervalSeconds * OUTBOX_POLL.MILLIS_PER_SECOND,
      );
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
    let handled = 0;
    try {
      const { outboxEvents } = this.database.dao;
      const actorId = await this.actors.getActorId(SYSTEM_COMPONENT.OUTBOX_PUBLISHER);
      const pending = await outboxEvents.getPending(
        OUTBOX_POLL.BATCH_SIZE,
        OUTBOX_POLL.MAX_ATTEMPTS,
      );
      for (const event of pending) {
        if (await this.process(event, actorId)) {
          handled++;
        }
      }
    } catch (error) {
      this.logger.error(`Outbox round failed: ${safeDetail(error)}`);
    } finally {
      this.running = false;
    }
    return handled;
  }

  private async process(event: OutboxEventRow, actorId: number): Promise<boolean> {
    const { outboxEvents } = this.database.dao;
    let reports: DeliveryReport[];
    try {
      reports = await this.notifications.handle(event);
    } catch (error) {
      reports = [{ status: EVENT_LOG_STATUS.FAILED, detail: safeDetail(error), durationMs: 0 }];
    }
    await this.log(event, reports, actorId);
    if (reports.some((report) => report.status === EVENT_LOG_STATUS.FAILED)) {
      await outboxEvents.recordFailure(event.id, actorId);
      this.logger.error(`Event ${event.id} (${event.type}) failed, will try again`);
      return false;
    }
    await outboxEvents.markPublished(event.id, actorId, this.notifications.redactionsOf(event));
    return true;
  }

  /** A log that cannot be written must not undo or repeat the work that was done. */
  private async log(event: OutboxEventRow, reports: DeliveryReport[], actorId: number) {
    try {
      for (const report of reports) {
        await this.database.dao.outboxEventLogs.add({
          outboxEventId: event.id,
          channel: report.channel,
          status: report.status,
          attempt: event.attempts + 1,
          detail: report.detail,
          durationMs: report.durationMs,
          createdBy: actorId,
          updatedBy: actorId,
        });
      }
    } catch (error) {
      this.logger.error(`Event ${event.id} log not written: ${safeDetail(error)}`);
    }
  }
}
