/** The few parts of Stripe.js the app uses, so the rest of the app never touches `window.Stripe`. */
export interface StripeElement {
  mount(target: HTMLElement): void;
  destroy(): void;
}

export interface StripeElements {
  create(type: string, options?: Record<string, unknown>): StripeElement;
}

export interface StripeConfirmResult {
  error?: { message?: string };
  paymentIntent?: { status: string };
}

export interface StripeClient {
  elements(options: Record<string, unknown>): StripeElements;
  /** Pay with the card form, or with a saved card by its id. */
  confirmPayment(
    options:
      | {
          elements: StripeElements;
          confirmParams: { return_url: string };
          redirect: 'if_required';
        }
      | {
          clientSecret: string;
          confirmParams: { return_url: string; payment_method: string };
          redirect: 'if_required';
        },
  ): Promise<StripeConfirmResult>;
}

export type StripeFactory = (publishableKey: string) => StripeClient;
