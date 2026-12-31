import { and, eq, isNull } from 'drizzle-orm';
import type {
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '../../enums/database.enum';
import type { NotificationTemplatesDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { notificationTemplates } from '../schema/notification-templates.schema';
import type { NotificationTemplateRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';

export class NotificationTemplatesDrizzleDao extends BaseDao implements NotificationTemplatesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'notification_templates');
  }

  getForEvent(
    eventType: OUTBOX_EVENT_TYPE,
    cancelReason?: ORDER_CANCEL_REASON,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]> {
    return this.run('getForEvent', { eventType, cancelReason }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.eventType, eventType),
            cancelReason
              ? eq(notificationTemplates.cancelReason, cancelReason)
              : isNull(notificationTemplates.cancelReason),
            isNull(notificationTemplates.deletedAt),
          ),
        ),
    );
  }

  getParts(
    channel: NOTIFICATION_CHANNEL,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]> {
    return this.run('getParts', { channel }, transaction, () =>
      this.executor(transaction)
        .select()
        .from(notificationTemplates)
        .where(
          and(
            eq(notificationTemplates.channel, channel),
            isNull(notificationTemplates.eventType),
            isNull(notificationTemplates.deletedAt),
          ),
        ),
    );
  }
}
