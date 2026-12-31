import { Inject, Injectable } from '@nestjs/common';
import type {
  DatabaseConnection,
  NotificationTemplateRow,
  OrderRow,
  OutboxEventRow,
} from '@datastore';
import {
  BEHAVIOUR_TYPE,
  EVENT_LOG_STATUS,
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '@datastore';
import { currencyCodes } from '../common/currency-codes';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { safeDetail } from './delivery-detail.util';
import { NOTIFICATION_CHANNELS, SKIP_REASON, WEB_PATH } from './enums/notifications.enum';
import type {
  DeliveryReport,
  Notification,
  NotificationChannel,
} from './interfaces/notifications.interface';

const FALLBACK_NAME = 'there';
const FALLBACK_ITEM = 'Item no longer available';

/**
 * Turns one outbox event into a notification and hands it to every channel, each with its own
 * template, found in the `notification_templates` table by event and channel. An event with no
 * template tells the customer nothing. It says what happened on each channel and never throws for
 * a channel that fails: the publisher records that and tries the event again, and a channel that
 * already sent it is not asked twice.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    @Inject(NOTIFICATION_CHANNELS) private readonly channels: NotificationChannel[],
  ) {}

  async handle(event: OutboxEventRow): Promise<DeliveryReport[]> {
    let templates: NotificationTemplateRow[];
    let notification: Notification | SKIP_REASON;
    try {
      templates = await this.database.dao.notificationTemplates.getForEvent(
        event.type,
        this.cancelReasonOf(event),
      );
      if (templates.length === 0) {
        return [skipped(SKIP_REASON.NO_TEMPLATE)];
      }
      notification = await this.build(event);
    } catch (error) {
      return [{ status: EVENT_LOG_STATUS.FAILED, detail: safeDetail(error), durationMs: 0 }];
    }
    if (typeof notification === 'string') {
      return [skipped(notification)];
    }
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

  /** A cancelled order has one template per reason; an old event with no reason is a failed payment. */
  private cancelReasonOf(event: OutboxEventRow): ORDER_CANCEL_REASON | undefined {
    if (event.type !== OUTBOX_EVENT_TYPE.ORDER_CANCELLED) {
      return undefined;
    }
    const { reason } = event.payload as { reason?: ORDER_CANCEL_REASON };
    return reason ?? ORDER_CANCEL_REASON.PAYMENT_FAILED;
  }

  private async build(event: OutboxEventRow): Promise<Notification | SKIP_REASON> {
    const { orders, userIdentities, payments } = this.database.dao;
    const order = await orders.getById(Number((event.payload as { orderId?: string }).orderId));
    if (!order) {
      return SKIP_REASON.NO_ORDER;
    }
    const user = await userIdentities.getById(order.userIdentityId);
    if (!user) {
      return SKIP_REASON.NO_RECIPIENT;
    }
    const payment = await payments.getByOrderId(order.id);
    const web = this.config.notifications.webBaseUrl;
    return {
      recipient: {
        userIdentityId: user.id,
        name: user.fullName?.split(' ')[0] || FALLBACK_NAME,
        email: user.email ?? undefined,
        allows: { [NOTIFICATION_CHANNEL.EMAIL]: await this.allowsEmail(user.id) },
      },
      order: {
        id: order.id,
        createdAt: order.createdAt,
        currency: await this.currencyOf(order),
        total: order.totalAmount,
        items: await this.linesOf(order.id),
        payBy: payment?.expiresAt,
      },
      links: {
        pay: `${web}${WEB_PATH.ORDERS}/${order.id}/${WEB_PATH.PAY}`,
        order: `${web}${WEB_PATH.ORDERS}/${order.id}`,
        newOrder: `${web}${WEB_PATH.NEW_ORDER}`,
      },
    };
  }

  private async currencyOf(order: OrderRow): Promise<string> {
    const codes = await currencyCodes(this.database.dao.currencies, [order.currencyId]);
    return codes.get(order.currencyId) ?? '';
  }

  private async linesOf(orderId: number) {
    const { orderItems, inventory } = this.database.dao;
    const items = await orderItems.getByOrderId(orderId);
    const products = await inventory.getByIds(items.map((item) => item.productId));
    const names = new Map(products.map((product) => [product.id, product.name]));
    return items.map((item) => ({
      name: names.get(item.productId) ?? FALLBACK_ITEM,
      quantity: item.quantity,
      total: item.unitPrice * item.quantity,
    }));
  }

  /** A customer who turned email off gets none. Someone with no customer profile gets them. */
  private async allowsEmail(userIdentityId: number): Promise<boolean> {
    const { userIdentityAssociations, customers } = this.database.dao;
    const link = await userIdentityAssociations.getByIdentityAndType(
      userIdentityId,
      BEHAVIOUR_TYPE.CUSTOMER,
    );
    const customer = link && (await customers.getById(link.resourceId));
    return customer ? customer.notifyByEmail : true;
  }
}

function skipped(detail: SKIP_REASON): DeliveryReport {
  return { status: EVENT_LOG_STATUS.SKIPPED, detail, durationMs: 0 };
}
