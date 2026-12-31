import { INTEGRATION_PROVIDER } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import Stripe from 'stripe';
import { PAYMENT_EVENT, PAYMENT_METADATA } from '../enums/payments.enum';
import type {
  CreatePaymentInput,
  PaymentAdapter,
  ProviderEvent,
  ProviderPayment,
} from '../interfaces/payment-adapter.interface';

const STRIPE_EVENT_TO_PAYMENT_EVENT: Record<string, PAYMENT_EVENT | undefined> = {
  'payment_intent.succeeded': PAYMENT_EVENT.SUCCEEDED,
  'payment_intent.payment_failed': PAYMENT_EVENT.FAILED,
  'payment_intent.canceled': PAYMENT_EVENT.CANCELED,
  'charge.refunded': PAYMENT_EVENT.REFUNDED,
};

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
    const intent = await this.stripe.paymentIntents.create(
      {
        amount: input.amount,
        currency: input.currency,
        description: input.description,
        automatic_payment_methods: { enabled: true },
        metadata: {
          [PAYMENT_METADATA.PAYMENT_ID]: String(input.paymentId),
          [PAYMENT_METADATA.ORDER_ID]: String(input.orderId),
        },
      },
      { idempotencyKey: input.idempotencyKey },
    );
    return { providerRef: intent.id, clientSecret: requireSecret(intent) };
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
