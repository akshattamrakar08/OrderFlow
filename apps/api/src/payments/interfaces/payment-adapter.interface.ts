import type { INTEGRATION_PROVIDER } from '@datastore';
import type { PAYMENT_EVENT } from '../enums/payments.enum';

export interface CreatePaymentInput {
  /** In the minor unit of the currency. */
  amount: number;
  /** How the provider writes the currency. */
  currency: string;
  paymentId: number;
  orderId: number;
  /** What the customer sees on the statement and in the dashboard; some regulators require one. */
  description: string;
  /** The same key on every attempt, so a repeated call never charges twice. */
  idempotencyKey: string;
}

export interface ProviderPayment {
  providerRef: string;
  /** What the browser needs to take the card details; secret to the customer who is paying. */
  clientSecret: string;
}

export interface ProviderEvent {
  type: PAYMENT_EVENT;
  providerRef: string;
}

/**
 * The only way the system talks to a payment provider. Each provider has one adapter; the factory
 * picks it from `PAYMENT_PROVIDER`, so nothing else knows which provider is in use.
 */
export interface PaymentAdapter {
  readonly provider: INTEGRATION_PROVIDER;
  createPayment(input: CreatePaymentInput): Promise<ProviderPayment>;
  /** The client secret of a payment that already exists, for a customer who comes back. */
  getClientSecret(providerRef: string): Promise<string>;
  /** Stops a payment that was never paid. */
  cancel(providerRef: string): Promise<void>;
  refund(providerRef: string, idempotencyKey: string): Promise<void>;
  /**
   * Checks the signature and turns the provider's notification into a `ProviderEvent`.
   * Undefined for kinds of notification the system does not use. Throws `PAYMENT_WEBHOOK_INVALID`
   * if the signature does not match.
   */
  parseEvent(rawBody: Buffer, signature: string): ProviderEvent | undefined;
}
