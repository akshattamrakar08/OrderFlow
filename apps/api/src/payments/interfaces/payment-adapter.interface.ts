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
  /** The customer at the provider, so their saved cards can be used and a new one saved. */
  customerRef?: string;
}

export interface ProviderPayment {
  providerRef: string;
  /** What the browser needs to take the card details; secret to the customer who is paying. */
  clientSecret: string;
}

/** A saved card as the provider shows it: never the number, only what identifies it. */
export interface ProviderPaymentMethod {
  id: string;
  brand: string;
  last4: string;
  expiryMonth: number;
  expiryYear: number;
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
  /**
   * The customer for one of our users; the same user always gets the same customer. When the
   * earlier customer is gone at the provider, pass its reference as `replacing` to get a new one.
   * Methods that use a customer throw `PaymentCustomerMissingError` when it is gone.
   */
  ensureCustomer(userIdentityId: number, replacing?: string): Promise<string>;
  listMethods(customerRef: string): Promise<ProviderPaymentMethod[]>;
  /** Lets the payment form offer "save this card" for the customer. */
  createCustomerSession(customerRef: string): Promise<string>;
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
