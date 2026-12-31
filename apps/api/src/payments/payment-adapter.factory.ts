import { INTEGRATION_PROVIDER } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { ENV_VAR } from '../common/enums/runtime.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { StripePaymentAdapter } from './adapters/stripe.payment-adapter';
import type { PaymentAdapter } from './interfaces/payment-adapter.interface';

/** Picks the adapter for `PAYMENT_PROVIDER`. A new provider is a new adapter and a new case. */
export function createPaymentAdapter(payments: AppConfig['payments']): PaymentAdapter {
  const { provider, secrets } = payments;
  switch (provider) {
    case INTEGRATION_PROVIDER.STRIPE: {
      const secretKey = secrets[ENV_VAR.STRIPE_SECRET_KEY];
      const webhookSecret = secrets[ENV_VAR.STRIPE_WEBHOOK_SECRET];
      if (!secretKey || !webhookSecret) {
        throw new DomainError(ERROR_CODE.INTERNAL_ERROR, 'Stripe secrets are not configured');
      }
      return new StripePaymentAdapter(secretKey, webhookSecret);
    }
  }
}
