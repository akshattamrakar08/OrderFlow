import { PaymentCustomerMissingError } from './payment-customer-missing.error';
import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DatabaseConnection, PaymentRow, Transaction } from '@datastore';
import {
  DatabaseError,
  INTEGRATION_TYPE,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  RESOURCE_TYPE,
  PAYMENT_STATUS,
  SYSTEM_COMPONENT,
} from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { currentTraceparent } from '@utility/telemetry';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { SystemActorService } from '../users/system-actor.service';
import {
  PaymentPageResponseDto,
  PaymentResponseDto,
  PaymentSummaryResponseDto,
  SavedMethodsResponseDto,
  StartPaymentResponseDto,
} from './dto/payment.dto';
import {
  PAYMENT_ADAPTER,
  PAYMENT_KEY_PREFIX,
  PAYMENT_LIST_LIMIT,
  PAYMENT_OUTCOMES,
  PAYMENT_WINDOW,
  type PaymentOutcome,
} from './enums/payments.enum';
import type { PaymentAdapter } from './interfaces/payment-adapter.interface';
import { OrderUpdatesFeed } from '../realtime/order-updates.feed';

const PAYMENT_DESCRIPTION_PREFIX = 'OrderFlow order ';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    @Inject(PAYMENT_ADAPTER) private readonly adapter: PaymentAdapter,
    private readonly actors: SystemActorService,
    private readonly feed: OrderUpdatesFeed,
  ) {}

  /**
   * Starts paying for an order: records the payment and asks the provider for something the
   * browser can pay. It holds no stock: that happens when the customer presses the final Pay
   * button (`WorkflowService.attemptPayment`). Calling it again for the same order returns the
   * same payment while it can still be paid.
   */
  async start(actorId: number, orderId: number): Promise<StartPaymentResponseDto> {
    const order = await this.ownedOrder(actorId, orderId);
    const existing = await this.database.dao.payments.getByOrderId(orderId);
    if (existing) {
      return this.resume(existing, actorId);
    }
    if (order.status !== ORDER_STATUS.PENDING) {
      throw new DomainError(
        ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
        'Order is not waiting for payment',
      );
    }

    const integration = await this.integration();
    const { integrationCurrencies, payments } = this.database.dao;
    const providerCurrency = await integrationCurrencies.getByCurrency(
      integration.id,
      order.currencyId,
    );
    if (!providerCurrency) {
      throw new DomainError(
        ERROR_CODE.ORDER_CURRENCY_NOT_SUPPORTED,
        'Provider takes no such currency',
      );
    }

    let payment: PaymentRow;
    try {
      payment = await this.record(actorId, order.id, {
        idempotencyKey: `${PAYMENT_KEY_PREFIX.PAYMENT}${order.id}-${order.createdAt.getTime()}`,
        amount: order.totalAmount,
        currencyId: order.currencyId,
        integrationId: integration.id,
      });
    } catch (error) {
      if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
        // A second start for this order won the race: answer with its payment.
        const winner = await payments.getByOrderId(orderId);
        if (winner) {
          return this.resume(winner, actorId);
        }
      }
      throw error;
    }
    return this.openWithProvider(payment, providerCurrency.providerCode, actorId);
  }

  async getForOrder(actorId: number, orderId: number): Promise<PaymentResponseDto> {
    await this.ownedOrder(actorId, orderId);
    const payment = await this.database.dao.payments.getByOrderId(orderId);
    if (!payment) {
      throw new DomainError(ERROR_CODE.PAYMENT_NOT_FOUND, 'Payment not found');
    }
    return this.describe(payment, new PaymentResponseDto());
  }

  /** What a customer has saved, to pick from when paying. Empty until they have paid once. */
  async listMethods(actorId: number): Promise<SavedMethodsResponseDto> {
    const integration = await this.integration();
    const customer = await this.database.dao.integrationUserMappings.getByUser(
      actorId,
      integration.id,
    );
    if (!customer) {
      return { items: [] };
    }
    try {
      const items = await this.providerCall(
        () => this.adapter.listMethods(customer.providerRef),
        true,
      );
      return { items };
    } catch (error) {
      if (!(error instanceof PaymentCustomerMissingError)) {
        throw error;
      }
      await this.forgetCustomer(actorId);
      return { items: [] };
    }
  }

  async list(
    actorId: number,
    limit: number = PAYMENT_LIST_LIMIT.DEFAULT,
    offset = 0,
  ): Promise<PaymentPageResponseDto> {
    const { payments } = this.database.dao;
    const [rows, total] = await Promise.all([
      payments.getByUser(actorId, limit, offset),
      payments.countByUser(actorId),
    ]);
    const items = await Promise.all(
      rows.map(async (row) =>
        Object.assign(await this.describe(row, new PaymentSummaryResponseDto()), {
          createdAt: row.createdAt,
        }),
      ),
    );
    return { items, total, limit, offset };
  }

  /**
   * The provider's notification: verified, then recorded once however often it is repeated. It
   * only changes the payment and writes an outbox event; what the result means for the order and
   * its stock is decided by the workflow.
   */
  async handleWebhook(rawBody: Buffer, signature: string): Promise<void> {
    const event = this.adapter.parseEvent(rawBody, signature);
    if (!event) {
      return;
    }
    const integration = await this.integration();
    const payment = await this.database.dao.payments.getByProviderRef(
      integration.id,
      event.providerRef,
    );
    if (!payment) {
      this.logger.warn(`Payment event ${event.type} for an unknown payment`);
      return;
    }
    const actorId = await this.actors.getActorId(SYSTEM_COMPONENT.PAYMENT_WORKER);
    await this.settle(payment, PAYMENT_OUTCOMES[event.type], actorId);
    this.feed.publish(payment.orderId);
  }

  /** Moves the payment if it is in a state the outcome may follow, and writes the event in the same transaction. */
  private async settle(
    payment: PaymentRow,
    outcome: PaymentOutcome,
    actorId: number,
  ): Promise<void> {
    await this.database.runInTransaction(async (transaction) => {
      const moved = outcome.to
        ? await this.database.dao.payments.transition(
            payment.id,
            outcome.from,
            outcome.to,
            actorId,
            transaction,
          )
        : true;
      if (moved && outcome.event) {
        await this.emit(outcome.event, payment, actorId, transaction);
      }
    });
  }

  private async record(
    actorId: number,
    orderId: number,
    details: { idempotencyKey: string; amount: number; currencyId: number; integrationId: number },
  ): Promise<PaymentRow> {
    return this.database.runInTransaction(async (transaction) => {
      const payment = await this.database.dao.payments.add(
        {
          orderId,
          ...details,
          expiresAt: new Date(
            Date.now() + PAYMENT_WINDOW.VALID_HOURS * PAYMENT_WINDOW.MILLIS_PER_HOUR,
          ),
          createdBy: actorId,
          updatedBy: actorId,
        },
        transaction,
      );
      await this.emit(OUTBOX_EVENT_TYPE.PAYMENT_INITIATED, payment, actorId, transaction);
      return payment;
    });
  }

  private emit(
    type: OUTBOX_EVENT_TYPE,
    payment: PaymentRow,
    actorId: number,
    transaction: Transaction,
  ): Promise<void> {
    return this.database.dao.outboxEvents.add(
      {
        resourceType: RESOURCE_TYPE.ORDER,
        resourceId: payment.orderId,
        type,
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

  /**
   * Runs a call that needs the user's customer at the provider. If the provider no longer has
   * that customer (deleted there), the stored link is dropped, a new customer is made and the
   * call runs once more, so the user is simply onboarded again.
   */
  private async withCustomer<T>(
    userIdentityId: number,
    call: (customerRef: string, replaced: boolean) => Promise<T>,
  ): Promise<T> {
    const customerRef = await this.customerRef(userIdentityId);
    try {
      return await this.providerCall(() => call(customerRef, false), true);
    } catch (error) {
      if (!(error instanceof PaymentCustomerMissingError)) {
        throw error;
      }
      this.logger.warn(
        `Customer of user ${userIdentityId} is gone at the provider; onboarding again`,
      );
      await this.forgetCustomer(userIdentityId);
      const fresh = await this.customerRef(userIdentityId, customerRef);
      return this.providerCall(() => call(fresh, true));
    }
  }

  private async forgetCustomer(userIdentityId: number): Promise<void> {
    const { integrationUserMappings } = this.database.dao;
    const integration = await this.integration();
    const known = await integrationUserMappings.getByUser(userIdentityId, integration.id);
    if (known) {
      await integrationUserMappings.delete(known.id, userIdentityId);
    }
  }

  /** The user's customer at the provider, made the first time it is needed. */
  private async customerRef(userIdentityId: number, replacing?: string): Promise<string> {
    const { integrationUserMappings } = this.database.dao;
    const integration = await this.integration();
    const known = await integrationUserMappings.getByUser(userIdentityId, integration.id);
    if (known) {
      return known.providerRef;
    }
    const providerRef = await this.providerCall(() =>
      this.adapter.ensureCustomer(userIdentityId, replacing),
    );
    try {
      await integrationUserMappings.add({
        userIdentityId,
        integrationId: integration.id,
        providerRef,
        createdBy: userIdentityId,
        updatedBy: userIdentityId,
      });
    } catch (error) {
      if (!(error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY)) {
        throw error;
      }
    }
    return providerRef;
  }

  private async ownedOrder(actorId: number, orderId: number) {
    const order = await this.database.dao.orders.getById(orderId);
    if (!order || order.userIdentityId !== actorId) {
      throw new DomainError(ERROR_CODE.ORDER_NOT_FOUND, 'Order not found');
    }
    return order;
  }

  private async integration() {
    const row = await this.database.dao.integrations.getByProvider(
      INTEGRATION_TYPE.PAYMENT,
      this.adapter.provider,
    );
    if (!row) {
      throw new DomainError(
        ERROR_CODE.INTERNAL_ERROR,
        `No integration for ${this.adapter.provider}`,
      );
    }
    return row;
  }

  /** The same payment again: what it is now, with the secret while it can still be paid. */
  private async resume(payment: PaymentRow, actorId: number): Promise<StartPaymentResponseDto> {
    if (payment.status !== PAYMENT_STATUS.PENDING) {
      const order = await this.database.dao.orders.getById(payment.orderId);
      const orderOpen = order?.status === ORDER_STATUS.PENDING;
      throw new DomainError(
        payment.status === PAYMENT_STATUS.EXPIRED && orderOpen
          ? ERROR_CODE.PAYMENT_EXPIRED
          : ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
        `Payment is ${payment.status}`,
      );
    }
    if (payment.expiresAt.getTime() <= Date.now()) {
      throw new DomainError(ERROR_CODE.PAYMENT_EXPIRED, 'Time to pay has run out');
    }
    const order = await this.database.dao.orders.getById(payment.orderId);
    if (order?.status !== ORDER_STATUS.PENDING) {
      throw new DomainError(
        ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
        'Order is not waiting for payment',
      );
    }
    if (!payment.providerRef) {
      const providerCurrency = await this.database.dao.integrationCurrencies.getByCurrency(
        payment.integrationId,
        payment.currencyId,
      );
      if (!providerCurrency) {
        throw new DomainError(ERROR_CODE.INTERNAL_ERROR, 'Payment lost its order or currency');
      }
      return this.openWithProvider(payment, providerCurrency.providerCode, order.userIdentityId);
    }
    const clientSecret = await this.providerCall(() =>
      this.adapter.getClientSecret(payment.providerRef as string),
    );
    return this.present(payment, clientSecret, actorId);
  }

  /**
   * Creates the provider's payment and links it. If the provider is down the payment stays,
   * holding its stock until its time runs out; starting again retries the same payment.
   */
  private async openWithProvider(
    payment: PaymentRow,
    providerCurrency: string,
    actorId: number,
  ): Promise<StartPaymentResponseDto> {
    const created = await this.withCustomer(actorId, (customerRef, replaced) =>
      this.adapter.createPayment({
        amount: payment.amount,
        currency: providerCurrency,
        paymentId: payment.id,
        orderId: payment.orderId,
        description: `${PAYMENT_DESCRIPTION_PREFIX}${payment.orderId}`,
        idempotencyKey: replaced
          ? `${payment.idempotencyKey}-${customerRef}`
          : payment.idempotencyKey,
        customerRef,
      }),
    );
    await this.database.dao.payments.setProviderRef(payment.id, created.providerRef, actorId);
    return this.present(
      { ...payment, providerRef: created.providerRef },
      created.clientSecret,
      actorId,
    );
  }

  /** `keepMissingCustomer` lets the one caller that can repair a gone customer see that error. */
  private async providerCall<T>(call: () => Promise<T>, keepMissingCustomer = false): Promise<T> {
    try {
      return await call();
    } catch (error) {
      if (error instanceof DomainError) {
        throw error;
      }
      if (keepMissingCustomer && error instanceof PaymentCustomerMissingError) {
        throw error;
      }
      this.logger.error(`Payment provider call failed: ${(error as Error).message}`);
      throw new DomainError(ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE, 'Provider call failed');
    }
  }

  private async present(
    payment: PaymentRow,
    clientSecret: string,
    actorId: number,
  ): Promise<StartPaymentResponseDto> {
    const response = await this.describe(payment, new StartPaymentResponseDto());
    response.clientSecret = clientSecret;
    response.customerSessionSecret = await this.withCustomer(actorId, (customerRef) =>
      this.adapter.createCustomerSession(customerRef),
    );
    response.publishableKey = this.config.payments.secrets[ENV_VAR.STRIPE_PUBLISHABLE_KEY] ?? '';
    return response;
  }

  private async describe<T extends PaymentResponseDto>(payment: PaymentRow, target: T): Promise<T> {
    const currency = await this.database.dao.currencies.getById(payment.currencyId);
    return Object.assign(target, {
      id: payment.id,
      orderId: payment.orderId,
      status: payment.status,
      amount: payment.amount,
      currency: currency?.code ?? '',
      expiresAt: payment.expiresAt,
    });
  }
}
