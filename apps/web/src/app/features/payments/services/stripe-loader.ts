import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';
import { STRIPE_JS_URL } from '../constants/payment.constant';
import { StripeClient, StripeFactory } from '../interfaces/stripe.interface';

interface StripeWindow {
  Stripe?: StripeFactory;
}

/**
 * Loads Stripe.js from Stripe when the payment screen needs it, and only then, so the rest of the
 * app does not carry it. Stripe asks that the script always comes from its own address.
 */
@Injectable({ providedIn: 'root' })
export class StripeLoader {
  private readonly document = inject(DOCUMENT);
  private script?: Promise<StripeFactory>;

  async load(publishableKey: string): Promise<StripeClient> {
    this.script ??= this.inject();
    return (await this.script)(publishableKey);
  }

  private inject(): Promise<StripeFactory> {
    const win = this.document.defaultView as unknown as StripeWindow;
    if (win.Stripe) return Promise.resolve(win.Stripe);
    return new Promise((resolve, reject) => {
      const script = this.document.createElement('script');
      script.src = STRIPE_JS_URL;
      script.async = true;
      script.onload = () =>
        win.Stripe ? resolve(win.Stripe) : reject(new Error('Stripe.js did not start'));
      script.onerror = () => {
        this.script = undefined;
        reject(new Error('Stripe.js could not be loaded'));
      };
      this.document.head.appendChild(script);
    });
  }
}
