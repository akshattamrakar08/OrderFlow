import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow } from '@datastore';
import { CONSUMER, EVENT_LOG_STATUS, SYSTEM_COMPONENT } from '@datastore';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { QUEUE } from '../messaging/enums/messaging.enum';
import type { HandlerContext, MessageHandler } from '../messaging/interfaces/messaging.interface';
import { MessageConsumer } from '../messaging/message-consumer.service';
import { safeDetail } from './delivery-detail.util';
import type { DeliveryReport } from './interfaces/notifications.interface';
import { NotificationsService } from './notifications.service';

/**
 * Sends the notification for each event on the notification queue. Every try is written to
 * `outbox_event_logs` outside the handler's transaction, so a failed try is still on record. If
 * any channel failed the handler throws: the queue delivers the message again, and a channel that
 * already sent it is skipped. Once all is well, payload keys that were only needed for sending
 * (a one-time code) are removed.
 */
@Injectable()
export class NotificationMessageHandler implements MessageHandler, OnModuleInit {
  readonly queue = QUEUE.NOTIFICATION;
  readonly consumer = CONSUMER.NOTIFICATION_WORKER;
  readonly component = SYSTEM_COMPONENT.NOTIFICATION_WORKER;
  private readonly logger = new Logger(NotificationMessageHandler.name);

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly notifications: NotificationsService,
    private readonly consumers: MessageConsumer,
  ) {}

  onModuleInit(): void {
    if (!this.config.notifications.email) {
      this.logger.warn(
        'No email account is set: notifications wait on the queue and no email is sent',
      );
      return;
    }
    this.consumers.register(this);
  }

  async handle(event: OutboxEventRow, context: HandlerContext): Promise<void> {
    let reports: DeliveryReport[];
    try {
      reports = await this.notifications.handle(event);
    } catch (error) {
      reports = [{ status: EVENT_LOG_STATUS.FAILED, detail: safeDetail(error), durationMs: 0 }];
    }
    await this.log(event, reports, context);
    if (reports.some((report) => report.status === EVENT_LOG_STATUS.FAILED)) {
      throw new Error(`Event ${event.id} (${event.type}) failed on a channel`);
    }
    await this.database.dao.outboxEvents.redactPayload(
      event.id,
      this.notifications.redactionsOf(event),
      context.actorId,
      context.transaction,
    );
  }

  /** A log that cannot be written must not undo or repeat the work that was done. */
  private async log(event: OutboxEventRow, reports: DeliveryReport[], context: HandlerContext) {
    try {
      for (const report of reports) {
        await this.database.dao.outboxEventLogs.add({
          outboxEventId: event.id,
          channel: report.channel,
          status: report.status,
          attempt: context.attempt,
          detail: report.detail,
          durationMs: report.durationMs,
          createdBy: context.actorId,
          updatedBy: context.actorId,
        });
      }
    } catch (error) {
      this.logger.error(`Event ${event.id} log not written: ${safeDetail(error)}`);
    }
  }
}
