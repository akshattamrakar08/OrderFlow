import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, OrderRow, OutboxEventRow } from '@datastore';
import {
  BEHAVIOUR_TYPE,
  NOTIFICATION_CHANNEL,
  ORDER_CANCEL_REASON,
  OUTBOX_EVENT_TYPE,
} from '@datastore';
import { currencyCodes } from '../../common/currency-codes';
import { CONFIG_TOKEN } from '../../config/enums/config.enum';
import type { AppConfig } from '../../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../../datastore/enums/datastore.enum';
import { NOTIFICATION_SUBJECT, SKIP_REASON, WEB_PATH } from '../enums/notifications.enum';
import type { Notification, NotificationHandler } from '../interfaces/notifications.interface';

const FALLBACK_NAME = 'there';
const FALLBACK_ITEM = 'Item no longer available';

/** The events of an order and its payment: placed, payment started, confirmed, cancelled, refunded. */
@Injectable()
export class OrderNotificationHandler implements NotificationHandler {
  readonly events = [
    OUTBOX_EVENT_TYPE.ORDER_CREATED,
    OUTBOX_EVENT_TYPE.INVENTORY_RESERVED,
    OUTBOX_EVENT_TYPE.INVENTORY_RESERVATION_FAILED,
    OUTBOX_EVENT_TYPE.PAYMENT_INITIATED,
    OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
    OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
    OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
    OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED,
    OUTBOX_EVENT_TYPE.ORDER_CONFIRMED,
    OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
  ] as const;

  readonly redact = [] as const;

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** A cancelled order has one template per reason; an old event with no reason is a failed payment. */
  cancelReason(event: OutboxEventRow): ORDER_CANCEL_REASON | undefined {
    if (event.type !== OUTBOX_EVENT_TYPE.ORDER_CANCELLED) {
      return undefined;
    }
    const { reason } = event.payload as { reason?: ORDER_CANCEL_REASON };
    return reason ?? ORDER_CANCEL_REASON.PAYMENT_FAILED;
  }

  async build(event: OutboxEventRow): Promise<Notification | SKIP_REASON> {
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
      subject: NOTIFICATION_SUBJECT.ORDER,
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
