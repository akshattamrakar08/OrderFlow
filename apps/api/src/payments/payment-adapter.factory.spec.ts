import { INTEGRATION_PROVIDER } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { StripePaymentAdapter } from './adapters/stripe.payment-adapter';
import { createPaymentAdapter } from './payment-adapter.factory';

const base = { reservationTtlSeconds: 300, sweepIntervalSeconds: 0 };

describe('createPaymentAdapter', () => {
  it('builds the Stripe adapter for STRIPE', () => {
    const adapter = createPaymentAdapter({
      ...base,
      provider: INTEGRATION_PROVIDER.STRIPE,
      secrets: {
        [ENV_VAR.STRIPE_SECRET_KEY]: 'sk_test_x',
        [ENV_VAR.STRIPE_WEBHOOK_SECRET]: 'whsec_x',
      },
    });
    expect(adapter).toBeInstanceOf(StripePaymentAdapter);
    expect(adapter.provider).toBe(INTEGRATION_PROVIDER.STRIPE);
  });

  it('refuses to start without the provider’s secrets', () => {
    expect(() =>
      createPaymentAdapter({ ...base, provider: INTEGRATION_PROVIDER.STRIPE, secrets: {} }),
    ).toThrow(expect.objectContaining({ code: ERROR_CODE.INTERNAL_ERROR }));
  });
});
