import type {
  EVENT_LOG_STATUS,
  NOTIFICATION_CHANNEL,
  NotificationTemplateRow,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
  OutboxEventRow,
} from '@datastore';
import type { NOTIFICATION_SUBJECT, SKIP_REASON } from '../enums/notifications.enum';

export interface NotificationRecipient {
  userIdentityId: number;
  /** First name, or a neutral word when we do not know it. */
  name: string;
  email?: string;
  /** What the customer allows on each channel. */
  allows: Record<NOTIFICATION_CHANNEL, boolean>;
}

export interface NotificationLine {
  name: string;
  quantity: number;
  /** In the currency's minor unit. */
  total: number;
}

interface NotificationBase {
  recipient: NotificationRecipient;
}

/** Something that happened to an order. */
export interface OrderNotification extends NotificationBase {
  subject: NOTIFICATION_SUBJECT.ORDER;
  order: {
    id: number;
    createdAt: Date;
    currency: string;
    /** In the currency's minor unit. */
    total: number;
    items: NotificationLine[];
    /** When the held items go back on sale; only for an order being paid. */
    payBy?: Date;
  };
  links: { pay: string; order: string; newOrder: string };
}

/** Something about the person's account: a code to confirm the email, or a welcome. */
export interface AccountNotification extends NotificationBase {
  subject: NOTIFICATION_SUBJECT.ACCOUNT;
  /** The one-time code, when this notification carries one. */
  code?: string;
  codeMinutes?: number;
  links: { home: string };
}

/** What happened and to whom, with no wording and no layout: each channel decides how to say it. */
export type Notification = OrderNotification | AccountNotification;

/**
 * Knows one group of events (the order ones, the account ones): how to find who it is for and
 * what happened, and which payload keys must not outlive sending (a one-time code).
 */
export interface NotificationHandler {
  readonly events: readonly OUTBOX_EVENT_TYPE[];
  /** Payload keys removed from the event once it is handled. */
  readonly redact: readonly string[];
  /** For events that have one template per reason (a cancelled order). */
  cancelReason?(event: OutboxEventRow): ORDER_CANCEL_REASON | undefined;
  build(event: OutboxEventRow): Promise<Notification | SKIP_REASON>;
}

export interface DeliveryResult {
  status: EVENT_LOG_STATUS.SENT | EVENT_LOG_STATUS.SKIPPED;
  /** Why it was skipped. */
  detail?: string;
}

/**
 * One way to reach a customer: email, and later a websocket push or a mobile push. The service
 * builds the `Notification` once and gives each channel its own template (found in the table by
 * event and channel); a channel says whether it sent it, skipped it (the customer has no address,
 * turned it off), or throws if it could not.
 */
export interface NotificationChannel {
  readonly channel: NOTIFICATION_CHANNEL;
  deliver(notification: Notification, template: NotificationTemplateRow): Promise<DeliveryResult>;
}

/** What happened to one event on one channel, for the event log. */
export interface DeliveryReport {
  /** Undefined when no channel was involved (the event sends nothing). */
  channel?: NOTIFICATION_CHANNEL;
  status: EVENT_LOG_STATUS;
  detail?: string;
  durationMs: number;
}
