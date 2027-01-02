/** The few parts of Stripe.js the app uses, so the rest of the app never touches `window.Stripe`. */
export interface StripeAddress {
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  postal_code: string;
  country: string;
}

export interface StripeNamedAddress {
  name: string;
  address: StripeAddress;
}

export interface StripeElement {
  mount(target: HTMLElement): void;
  destroy(): void;
  /** Only the address element: what the customer has typed so far. */
  getValue?(): Promise<{ complete: boolean; value: StripeNamedAddress }>;
}

export interface StripeElements {
  create(type: string, options?: Record<string, unknown>): StripeElement;
  /** Checks every field of the form and shows what is missing, before anything is held or sent. */
  submit(): Promise<{ error?: { message?: string } }>;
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
          confirmParams: {
            return_url: string;
            payment_method: string;
            /** A saved card carries no address; the provider needs the customer's name and address. */
            shipping: StripeNamedAddress;
          };
          redirect: 'if_required';
        },
  ): Promise<StripeConfirmResult>;
}

export type StripeFactory = (publishableKey: string) => StripeClient;
