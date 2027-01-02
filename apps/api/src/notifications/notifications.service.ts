import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, NotificationTemplateRow, OutboxEventRow } from '@datastore';
import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '@datastore';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { safeDetail } from './delivery-detail.util';
import { NOTIFICATION_CHANNELS, SKIP_REASON } from './enums/notifications.enum';
import type {
  DeliveryReport,
  Notification,
  NotificationChannel,
} from './interfaces/notifications.interface';
import { NotificationHandlerFactory } from './notification-handler.factory';

/**
 * Turns one outbox event into a notification and hands it to every channel. The handler for the
 * event's group (order events, account events) builds the notification; each channel gets its own
 * template, found in the `notification_templates` table by event and channel. An event with no
 * handler or no template tells nobody anything. It says what happened on each channel and never
 * throws for a channel that fails: the publisher records that and tries the event again, and a
 * channel that already sent it is not asked twice.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(NOTIFICATION_CHANNELS) private readonly channels: NotificationChannel[],
    private readonly handlers: NotificationHandlerFactory,
  ) {}

  /** Payload keys to remove once the event is handled (for example a one-time code). */
  redactionsOf(event: OutboxEventRow): readonly string[] {
    return this.handlers.for(event.type)?.redact ?? [];
  }

  async handle(event: OutboxEventRow): Promise<DeliveryReport[]> {
    const handler = this.handlers.for(event.type);
    if (!handler) {
      return [skipped(SKIP_REASON.NO_HANDLER)];
    }
    let templates: NotificationTemplateRow[];
    let notification: Notification | SKIP_REASON;
    try {
      templates = await this.database.dao.notificationTemplates.getForEvent(
        event.type,
        handler.cancelReason?.(event),
      );
      if (templates.length === 0) {
        return [skipped(SKIP_REASON.NO_TEMPLATE)];
      }
      notification = await handler.build(event);
    } catch (error) {
      return [{ status: EVENT_LOG_STATUS.FAILED, detail: safeDetail(error), durationMs: 0 }];
    }
    if (typeof notification === 'string') {
      return [skipped(notification)];
    }
    return this.deliverAll(event, notification, templates);
  }

  private async deliverAll(
    event: OutboxEventRow,
    notification: Notification,
    templates: NotificationTemplateRow[],
  ): Promise<DeliveryReport[]> {
    const sent = await this.alreadySent(event.id);
    const reports: DeliveryReport[] = [];
    for (const channel of this.channels) {
      const template = templates.find((candidate) => candidate.channel === channel.channel);
      if (!template) {
        reports.push({ ...skipped(SKIP_REASON.NO_TEMPLATE), channel: channel.channel });
      } else if (sent.has(channel.channel)) {
        reports.push({ ...skipped(SKIP_REASON.ALREADY_SENT), channel: channel.channel });
      } else {
        reports.push(await this.deliver(channel, notification, template));
      }
    }
    return reports;
  }

  private async deliver(
    channel: NotificationChannel,
    notification: Notification,
    template: NotificationTemplateRow,
  ): Promise<DeliveryReport> {
    const started = Date.now();
    try {
      const result = await channel.deliver(notification, template);
      return { channel: channel.channel, ...result, durationMs: Date.now() - started };
    } catch (error) {
      return {
        channel: channel.channel,
        status: EVENT_LOG_STATUS.FAILED,
        detail: safeDetail(error),
        durationMs: Date.now() - started,
      };
    }
  }

  private async alreadySent(eventId: number): Promise<Set<NOTIFICATION_CHANNEL>> {
    const logs = await this.database.dao.outboxEventLogs.getByEvent(eventId);
    return new Set(
      logs
        .filter((log) => log.status === EVENT_LOG_STATUS.SENT && log.channel)
        .map((log) => log.channel as NOTIFICATION_CHANNEL),
    );
  }
}

function skipped(detail: SKIP_REASON): DeliveryReport {
  return { status: EVENT_LOG_STATUS.SKIPPED, detail, durationMs: 0 };
}
