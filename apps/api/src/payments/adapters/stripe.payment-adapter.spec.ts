import { INTEGRATION_PROVIDER } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import Stripe from 'stripe';
import { PAYMENT_EVENT } from '../enums/payments.enum';
import { PaymentCustomerMissingError } from '../payment-customer-missing.error';
import { StripePaymentAdapter } from './stripe.payment-adapter';

const SECRET = 'whsec_test_secret';
const stripe = new Stripe('sk_test_x');

function signed(type: string, object: object): { body: Buffer; signature: string } {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object } });
  return {
    body: Buffer.from(payload),
    signature: stripe.webhooks.generateTestHeaderString({ payload, secret: SECRET }),
  };
}

describe('StripePaymentAdapter', () => {
  const adapter = new StripePaymentAdapter('sk_test_x', SECRET);

  it('is the Stripe provider', () => {
    expect(adapter.provider).toBe(INTEGRATION_PROVIDER.STRIPE);
  });

  it.each([
    ['payment_intent.succeeded', PAYMENT_EVENT.SUCCEEDED],
    ['payment_intent.payment_failed', PAYMENT_EVENT.FAILED],
    ['payment_intent.canceled', PAYMENT_EVENT.CANCELED],
  ])('turns %s into %s', (type, expected) => {
    const { body, signature } = signed(type, { id: 'pi_1', object: 'payment_intent' });
    expect(adapter.parseEvent(body, signature)).toEqual({ type: expected, providerRef: 'pi_1' });
  });

  it('finds the payment behind a refunded charge', () => {
    const { body, signature } = signed('charge.refunded', {
      id: 'ch_1',
      object: 'charge',
      payment_intent: 'pi_2',
    });
    expect(adapter.parseEvent(body, signature)).toEqual({
      type: PAYMENT_EVENT.REFUNDED,
      providerRef: 'pi_2',
    });
  });

  it('ignores kinds of notification it does not use', () => {
    const { body, signature } = signed('customer.created', { id: 'cus_1', object: 'customer' });
    expect(adapter.parseEvent(body, signature)).toBeUndefined();
  });

  it('rejects a signature made with another secret, or a changed body', () => {
    const { body, signature } = signed('payment_intent.succeeded', { id: 'pi_1' });
    const other = stripe.webhooks.generateTestHeaderString({
      payload: body.toString(),
      secret: 'whsec_other',
    });
    expect(() => adapter.parseEvent(body, other)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.PAYMENT_WEBHOOK_INVALID }),
    );
    expect(() => adapter.parseEvent(Buffer.from(body.toString() + ' '), signature)).toThrow(
      expect.objectContaining({ code: ERROR_CODE.PAYMENT_WEBHOOK_INVALID }),
    );
  });

  describe('customers and saved cards', () => {
    function withStripe(fake: object): StripePaymentAdapter {
      const own = new StripePaymentAdapter('sk_test_x', SECRET);
      Object.assign(own, { stripe: fake });
      return own;
    }

    it('keeps only what identifies a card, never more', async () => {
      const list = jest.fn().mockResolvedValue({
        data: [
          {
            id: 'pm_1',
            card: { brand: 'visa', last4: '4242', exp_month: 4, exp_year: 2036, fingerprint: 'x' },
          },
          { id: 'pm_2', card: null },
        ],
      });
      const own = withStripe({ customers: { listPaymentMethods: list } });
      expect(await own.listMethods('cus_1')).toEqual([
        { id: 'pm_1', brand: 'visa', last4: '4242', expiryMonth: 4, expiryYear: 2036 },
      ]);
      expect(list).toHaveBeenCalledWith('cus_1', expect.objectContaining({ type: 'card' }));
    });

    it('makes one customer per user, with the same key every time', async () => {
      const create = jest.fn().mockResolvedValue({ id: 'cus_9' });
      const own = withStripe({ customers: { create } });
      expect(await own.ensureCustomer(5)).toBe('cus_9');
      expect(create).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ idempotencyKey: 'customer-user-5' }),
      );
    });

    it('makes a new customer under a new key when the old one is given as replaced', async () => {
      const create = jest.fn().mockResolvedValue({ id: 'cus_10' });
      const own = withStripe({ customers: { create } });
      await own.ensureCustomer(5, 'cus_9');
      expect(create).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ idempotencyKey: 'customer-user-5-after-cus_9' }),
      );
    });

    it('reports a customer deleted at Stripe as missing, for every call that uses one', async () => {
      const gone = new Stripe.errors.StripeInvalidRequestError({
        type: 'invalid_request_error',
        code: 'resource_missing',
        param: 'customer',
        message: 'No such customer: cus_1',
      });
      const own = withStripe({
        paymentIntents: { create: jest.fn().mockRejectedValue(gone) },
        customers: { listPaymentMethods: jest.fn().mockRejectedValue(gone) },
        customerSessions: { create: jest.fn().mockRejectedValue(gone) },
      });
      await expect(own.listMethods('cus_1')).rejects.toBeInstanceOf(PaymentCustomerMissingError);
      await expect(own.createCustomerSession('cus_1')).rejects.toBeInstanceOf(
        PaymentCustomerMissingError,
      );
      await expect(
        own.createPayment({
          amount: 1,
          currency: 'inr',
          paymentId: 1,
          orderId: 1,
          description: 'x',
          idempotencyKey: 'k',
          customerRef: 'cus_1',
        }),
      ).rejects.toBeInstanceOf(PaymentCustomerMissingError);
    });

    it('lets the form save a new card but not show saved ones twice', async () => {
      const create = jest.fn().mockResolvedValue({ client_secret: 'cuss_x' });
      const own = withStripe({ customerSessions: { create } });
      expect(await own.createCustomerSession('cus_1')).toBe('cuss_x');
      expect(create).toHaveBeenCalledWith(
        expect.objectContaining({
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
    });
  });
});
