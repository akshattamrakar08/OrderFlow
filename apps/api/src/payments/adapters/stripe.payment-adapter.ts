import { INTEGRATION_PROVIDER } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import Stripe from 'stripe';
import { PaymentCustomerMissingError } from '../payment-customer-missing.error';
import { PAYMENT_EVENT, PAYMENT_KEY_PREFIX, PAYMENT_METADATA } from '../enums/payments.enum';
import type {
  CreatePaymentInput,
  PaymentAdapter,
  ProviderEvent,
  ProviderPayment,
  ProviderPaymentMethod,
} from '../interfaces/payment-adapter.interface';

const STRIPE_EVENT_TO_PAYMENT_EVENT: Record<string, PAYMENT_EVENT | undefined> = {
  'payment_intent.succeeded': PAYMENT_EVENT.SUCCEEDED,
  'payment_intent.payment_failed': PAYMENT_EVENT.FAILED,
  'payment_intent.canceled': PAYMENT_EVENT.CANCELED,
  'payment_intent.requires_action': PAYMENT_EVENT.ACTION_REQUIRED,
  'charge.refunded': PAYMENT_EVENT.REFUNDED,
};

const SAVED_METHODS_LIMIT = 10;

export class StripePaymentAdapter implements PaymentAdapter {
  readonly provider = INTEGRATION_PROVIDER.STRIPE;
  private readonly stripe: Stripe;

  constructor(
    secretKey: string,
    private readonly webhookSecret: string,
  ) {
    this.stripe = new Stripe(secretKey);
  }

  async createPayment(input: CreatePaymentInput): Promise<ProviderPayment> {
    const intent = await missingCustomerAware(() =>
      this.stripe.paymentIntents.create(
        {
          amount: input.amount,
          currency: input.currency,
          description: input.description,
          customer: input.customerRef,
          automatic_payment_methods: { enabled: true },
          metadata: {
            [PAYMENT_METADATA.PAYMENT_ID]: String(input.paymentId),
            [PAYMENT_METADATA.ORDER_ID]: String(input.orderId),
          },
        },
        { idempotencyKey: input.idempotencyKey },
      ),
    );
    return { providerRef: intent.id, clientSecret: requireSecret(intent) };
  }

  async ensureCustomer(userIdentityId: number, replacing?: string): Promise<string> {
    const key = `${PAYMENT_KEY_PREFIX.CUSTOMER}${userIdentityId}`;
    const customer = await this.stripe.customers.create(
      { metadata: { [PAYMENT_METADATA.USER_IDENTITY_ID]: String(userIdentityId) } },
      { idempotencyKey: replacing ? `${key}-after-${replacing}` : key },
    );
    return customer.id;
  }

  async listMethods(customerRef: string): Promise<ProviderPaymentMethod[]> {
    const methods = await missingCustomerAware(() =>
      this.stripe.customers.listPaymentMethods(customerRef, {
        type: 'card',
        limit: SAVED_METHODS_LIMIT,
      }),
    );
    return methods.data.flatMap((method) =>
      method.card
        ? [
            {
              id: method.id,
              brand: method.card.brand,
              last4: method.card.last4,
              expiryMonth: method.card.exp_month,
              expiryYear: method.card.exp_year,
            },
          ]
        : [],
    );
  }

  async createCustomerSession(customerRef: string): Promise<string> {
    const session = await missingCustomerAware(() =>
      this.stripe.customerSessions.create({
        customer: customerRef,
        components: {
          payment_element: {
            enabled: true,
            features: {
              payment_method_save: 'enabled',
              payment_method_save_usage: 'off_session',
              payment_method_redisplay: 'disabled',
            },
          },
        },
      }),
    );
    return session.client_secret;
  }

  async getClientSecret(providerRef: string): Promise<string> {
    return requireSecret(await this.stripe.paymentIntents.retrieve(providerRef));
  }

  async cancel(providerRef: string): Promise<void> {
    await this.stripe.paymentIntents.cancel(providerRef);
  }

  async refund(providerRef: string, idempotencyKey: string): Promise<void> {
    await this.stripe.refunds.create({ payment_intent: providerRef }, { idempotencyKey });
  }

  parseEvent(rawBody: Buffer, signature: string): ProviderEvent | undefined {
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, this.webhookSecret);
    } catch {
      throw new DomainError(ERROR_CODE.PAYMENT_WEBHOOK_INVALID, 'Signature check failed');
    }
    const type = STRIPE_EVENT_TO_PAYMENT_EVENT[event.type];
    const providerRef = type && paymentIntentOf(event);
    return type && providerRef ? { type, providerRef } : undefined;
  }
}

/** Stripe answers `resource_missing` for a customer that was deleted in its dashboard. */
async function missingCustomerAware<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    if (
      error instanceof Stripe.errors.StripeInvalidRequestError &&
      error.code === 'resource_missing' &&
      /customer/i.test(error.param ?? error.message)
    ) {
      throw new PaymentCustomerMissingError();
    }
    throw error;
  }
}

function requireSecret(intent: Stripe.PaymentIntent): string {
  if (!intent.client_secret) {
    throw new DomainError(ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE, 'No client secret returned');
  }
  return intent.client_secret;
}

/** Payment events carry the intent itself; refund events carry the charge, which names the intent. */
function paymentIntentOf(event: Stripe.Event): string | undefined {
  const object = event.data.object as { id?: string; payment_intent?: string | { id: string } };
  if (event.type.startsWith('charge.')) {
    const intent = object.payment_intent;
    return typeof intent === 'string' ? intent : intent?.id;
  }
  return object.id;
}
