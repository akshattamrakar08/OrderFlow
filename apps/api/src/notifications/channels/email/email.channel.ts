import type { NotificationTemplateRow } from '@datastore';
import { EVENT_LOG_STATUS, NOTIFICATION_CHANNEL } from '@datastore';
import { NOTIFICATION_SUBJECT, SKIP_REASON } from '../../enums/notifications.enum';
import type {
  DeliveryResult,
  Notification,
  NotificationChannel,
} from '../../interfaces/notifications.interface';
import { formatAmount, formatDate, formatTime } from './email-format.util';
import { EmailRenderer } from './email-renderer.service';
import type { EmailContext, EmailTransport } from './email.interface';

/** The notification as an email: wording and layout are the EJS template row from `notification_templates`. */
export class EmailChannel implements NotificationChannel {
  readonly channel = NOTIFICATION_CHANNEL.EMAIL;

  constructor(
    private readonly renderer: EmailRenderer,
    private readonly transport: EmailTransport,
    private readonly brand: string,
  ) {}

  async deliver(
    notification: Notification,
    template: NotificationTemplateRow,
  ): Promise<DeliveryResult> {
    const { recipient } = notification;
    if (!recipient.allows[NOTIFICATION_CHANNEL.EMAIL]) {
      return { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.OPTED_OUT };
    }
    if (!recipient.email) {
      return { status: EVENT_LOG_STATUS.SKIPPED, detail: SKIP_REASON.NO_ADDRESS };
    }
    const context = this.contextOf(notification);
    const { subject, html, text } = await this.renderer.render(template, context);
    await this.transport.send({ to: recipient.email, subject, html, text });
    return { status: EVENT_LOG_STATUS.SENT };
  }

  private contextOf(notification: Notification): EmailContext {
    const base = { brand: this.brand, name: notification.recipient.name };
    if (notification.subject === NOTIFICATION_SUBJECT.ACCOUNT) {
      return {
        ...base,
        code: notification.code ?? '',
        codeMinutes: notification.codeMinutes ?? 0,
        shopUrl: notification.links.home,
      };
    }
    const { order, links } = notification;
    return {
      ...base,
      orderId: String(order.id),
      placedOn: formatDate(order.createdAt),
      items: order.items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        total: formatAmount(item.total, order.currency),
      })),
      total: formatAmount(order.total, order.currency),
      expiresAt: order.payBy ? formatTime(order.payBy) : '',
      payUrl: links.pay,
      orderUrl: links.order,
      newOrderUrl: links.newOrder,
    };
  }
}
