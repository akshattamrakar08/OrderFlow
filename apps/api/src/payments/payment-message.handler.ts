import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow, PaymentRow } from '@datastore';
import {
  CONSUMER,
  OUTBOX_EVENT_TYPE,
  PAYMENT_STATUS,
  RESOURCE_TYPE,
  SYSTEM_COMPONENT,
} from '@datastore';
import { currentTraceparent } from '@utility/telemetry';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { QUEUE } from '../messaging/enums/messaging.enum';
import type { HandlerContext, MessageHandler } from '../messaging/interfaces/messaging.interface';
import { MessageConsumer } from '../messaging/message-consumer.service';
import { PAYMENT_ADAPTER, PAYMENT_KEY_PREFIX } from './enums/payments.enum';
import type { PaymentAdapter } from './interfaces/payment-adapter.interface';

type Step = (payment: PaymentRow, context: HandlerContext) => Promise<void>;

/**
 * Does what the workflow asks of the payment provider: drop a payment nobody will finish, or give
 * the money back. A refund that the provider refuses throws, so the queue delivers the request
 * again and, after the configured tries, sets it aside in the dead-letter queue.
 */
@Injectable()
export class PaymentMessageHandler implements MessageHandler, OnModuleInit {
  readonly queue = QUEUE.PAYMENT;
  readonly consumer = CONSUMER.PAYMENT_WORKER;
  readonly component = SYSTEM_COMPONENT.PAYMENT_WORKER;
  private readonly logger = new Logger(PaymentMessageHandler.name);
  private readonly steps: Partial<Record<OUTBOX_EVENT_TYPE, Step>> = {
    [OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED]: (payment) => this.cancel(payment),
    [OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED]: (payment, context) =>
      this.refund(payment, context),
  };

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(PAYMENT_ADAPTER) private readonly adapter: PaymentAdapter,
    private readonly consumers: MessageConsumer,
  ) {}

  onModuleInit(): void {
    this.consumers.register(this);
  }

  async handle(event: OutboxEventRow, context: HandlerContext): Promise<void> {
    const step = this.steps[event.type];
    const payment = step
      ? await this.database.dao.payments.getByOrderId(event.resourceId, context.transaction)
      : undefined;
    if (step && payment?.providerRef) {
      await step(payment, context);
    }
  }

  /** Perhaps it was just paid: then the success notification finds the order cancelled and refunds it. */
  private async cancel(payment: PaymentRow): Promise<void> {
    try {
      await this.adapter.cancel(payment.providerRef as string);
    } catch (error) {
      this.logger.warn(`Could not cancel payment ${payment.id}: ${(error as Error).message}`);
    }
  }

  private async refund(
    payment: PaymentRow,
    { transaction, actorId }: HandlerContext,
  ): Promise<void> {
    const { payments, outboxEvents } = this.database.dao;
    if (payment.status === PAYMENT_STATUS.REFUNDED) {
      return;
    }
    await payments.transition(
      payment.id,
      [PAYMENT_STATUS.SUCCEEDED],
      PAYMENT_STATUS.REFUND_PENDING,
      actorId,
      transaction,
    );
    await this.adapter.refund(
      payment.providerRef as string,
      `${PAYMENT_KEY_PREFIX.REFUND}${payment.id}`,
    );
    const moved = await payments.transition(
      payment.id,
      [PAYMENT_STATUS.REFUND_PENDING],
      PAYMENT_STATUS.REFUNDED,
      actorId,
      transaction,
    );
    if (moved) {
      await outboxEvents.add(
        {
          resourceType: RESOURCE_TYPE.ORDER,
          resourceId: payment.orderId,
          type: OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED,
          payload: {
            orderId: String(payment.orderId),
            paymentId: String(payment.id),
            amount: String(payment.amount),
          },
          traceContext: currentTraceparent(),
          createdBy: actorId,
          updatedBy: actorId,
        },
        transaction,
      );
    }
  }
}
