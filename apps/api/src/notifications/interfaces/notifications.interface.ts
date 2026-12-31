import type { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL, NotificationTemplateRow } from '@datastore';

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

/** What happened and to whom, with no wording and no layout: each channel decides how to say it. */
export interface Notification {
  recipient: NotificationRecipient;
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
