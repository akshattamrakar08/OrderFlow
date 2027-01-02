import type {
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '../../enums/database.enum';
import type { NotificationTemplateRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface NotificationTemplatesDao {
  /**
   * The live templates for an event, one per channel. For `ORDER_CANCELLED` pass the reason: each
   * reason has its own template. Empty when the event tells the customer nothing.
   */
  getForEvent(
    eventType: OUTBOX_EVENT_TYPE,
    cancelReason?: ORDER_CANCEL_REASON,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]>;
  /** The shared parts a channel's templates include (the layout's header, footer, button). */
  getParts(
    channel: NOTIFICATION_CHANNEL,
    transaction?: Transaction,
  ): Promise<NotificationTemplateRow[]>;
}
