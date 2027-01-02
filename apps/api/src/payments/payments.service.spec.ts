import { PaymentCustomerMissingError } from './payment-customer-missing.error';
import { INTEGRATION_PROVIDER, ORDER_STATUS, OUTBOX_EVENT_TYPE, PAYMENT_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { PAYMENT_EVENT } from './enums/payments.enum';
import { OrderUpdatesFeed } from '../realtime/order-updates.feed';
import { PaymentsService } from './payments.service';

const USER = 80_000_000_000_001;
const WORKER = 80_000_000_000_009;
const TRANSACTION = { transaction: true };
const FUTURE = new Date(Date.now() + 5 * 60_000);
const PAST = new Date(Date.now() - 1_000);

function payment(overrides: Record<string, unknown> = {}) {
  return {
    id: 40,
    orderId: 10,
    status: PAYMENT_STATUS.PENDING,
    amount: 1_250,
    currencyId: 3,
    integrationId: 7,
    providerRef: 'pi_1',
    idempotencyKey: 'payment-order-10',
    expiresAt: FUTURE,
    ...overrides,
  };
}

const ORDER_CREATED_AT = new Date('2027-01-01T08:00:00.123Z');

function setup() {
  const dao = {
    orders: {
      getById: jest.fn().mockResolvedValue({
        id: 10,
        userIdentityId: USER,
        status: ORDER_STATUS.PENDING,
        totalAmount: 1_250,
        currencyId: 3,
        createdAt: ORDER_CREATED_AT,
      }),
      transition: jest.fn().mockResolvedValue(true),
    },
    payments: {
      getByOrderId: jest.fn().mockResolvedValue(undefined),
      getById: jest.fn(),
      getByProviderRef: jest.fn().mockResolvedValue(payment()),
      add: jest
        .fn()
        .mockImplementation((row: object) =>
          Promise.resolve(payment({ ...row, providerRef: null })),
        ),
      setProviderRef: jest.fn().mockResolvedValue(true),
      transition: jest.fn().mockResolvedValue(true),
      getByUser: jest.fn().mockResolvedValue([]),
      countByUser: jest.fn().mockResolvedValue(0),
    },
    integrationUserMappings: {
      getByUser: jest.fn().mockResolvedValue({ providerRef: 'cus_1' }),
      add: jest.fn().mockResolvedValue({}),
      delete: jest.fn().mockResolvedValue(true),
    },
    integrations: { getByProvider: jest.fn().mockResolvedValue({ id: 7 }) },
    integrationCurrencies: {
      getByCurrency: jest.fn().mockResolvedValue({ providerCode: 'inr' }),
    },
    currencies: { getById: jest.fn().mockResolvedValue({ id: 3, code: 'INR' }) },
    outboxEvents: { add: jest.fn() },
  };
  const database = {
    dao,
    runInTransaction: jest.fn((work: (transaction: unknown) => Promise<unknown>) =>
      work(TRANSACTION),
    ),
  };
  const adapter = {
    provider: INTEGRATION_PROVIDER.STRIPE,
    createPayment: jest.fn().mockResolvedValue({ providerRef: 'pi_1', clientSecret: 'secret_1' }),
    getClientSecret: jest.fn().mockResolvedValue('secret_again'),
    ensureCustomer: jest.fn().mockResolvedValue('cus_new'),
    listMethods: jest.fn().mockResolvedValue([]),
    createCustomerSession: jest.fn().mockResolvedValue('cuss_secret'),
    cancel: jest.fn().mockResolvedValue(undefined),
    refund: jest.fn().mockResolvedValue(undefined),
    parseEvent: jest.fn(),
  };
  const config = {
    payments: {
      secrets: { [ENV_VAR.STRIPE_PUBLISHABLE_KEY]: 'pk_test_x' },
    },
  };
  const actors = { getActorId: jest.fn().mockResolvedValue(WORKER) };
  const feed = new OrderUpdatesFeed();
  const service = new PaymentsService(
    database as never,
    config as never,
    adapter as never,
    actors as never,
    feed,
  );
  return { dao, database, adapter, feed, service };
}

function eventTypes(dao: ReturnType<typeof setup>['dao']): string[] {
  return dao.outboxEvents.add.mock.calls.map((call) => (call[0] as { type: string }).type);
}

describe('PaymentsService', () => {
  describe('start', () => {
    it('records the payment without holding any stock, and returns the client secret', async () => {
      const { dao, adapter, service } = setup();
      const started = await service.start(USER, 10);

      const row = dao.payments.add.mock.calls[0][0] as { expiresAt: Date; idempotencyKey: string };
      expect(row.idempotencyKey).toBe(`payment-order-10-${ORDER_CREATED_AT.getTime()}`);
      expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 23 * 3_600_000);
      expect(adapter.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 1_250,
          currency: 'inr',
          description: 'OrderFlow order 10',
          idempotencyKey: `payment-order-10-${ORDER_CREATED_AT.getTime()}`,
        }),
      );
      expect(dao.payments.setProviderRef).toHaveBeenCalledWith(40, 'pi_1', USER);
      expect(started).toMatchObject({
        id: 40,
        currency: 'INR',
        clientSecret: 'secret_1',
        publishableKey: 'pk_test_x',
      });
    });

    it('treats another customer’s order as missing', async () => {
      const { service } = setup();
      await expect(service.start(USER + 1, 10)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_NOT_FOUND,
      });
    });

    it('refuses an order that is no longer waiting for payment', async () => {
      const { dao, service } = setup();
      dao.orders.getById.mockResolvedValue({
        id: 10,
        userIdentityId: USER,
        status: ORDER_STATUS.CANCELLED,
      });
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
      });
    });

    it('refuses to resume the payment of an order that was cancelled meanwhile', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      dao.orders.getById.mockResolvedValue({
        id: 10,
        userIdentityId: USER,
        status: ORDER_STATUS.CANCELLED,
      });
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
      });
    });

    it('keeps the payment when the provider is down, and retries it next time', async () => {
      const { dao, adapter, service } = setup();
      adapter.createPayment.mockRejectedValueOnce(new Error('network'));
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE,
      });

      dao.payments.getByOrderId.mockResolvedValue(payment({ providerRef: null }));
      const retried = await service.start(USER, 10);
      expect(retried.clientSecret).toBe('secret_1');
      expect(dao.payments.add).toHaveBeenCalledTimes(1);
    });

    it('returns the same payment and a fresh secret when started again in time', async () => {
      const { dao, adapter, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      const again = await service.start(USER, 10);
      expect(again.clientSecret).toBe('secret_again');
      expect(adapter.createPayment).not.toHaveBeenCalled();
    });

    it('says the time has run out once the payment window is over', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment({ expiresAt: PAST }));
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_EXPIRED,
      });
      dao.payments.getByOrderId.mockResolvedValue(payment({ status: PAYMENT_STATUS.EXPIRED }));
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_EXPIRED,
      });
    });
  });

  describe('webhook', () => {
    const say = (type: PAYMENT_EVENT) => ({ type, providerRef: 'pi_1' });

    it('ignores kinds of notification the system does not use', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(undefined);
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.getByProviderRef).not.toHaveBeenCalled();
    });

    it('lets a bad signature through as the adapter’s error', async () => {
      const { adapter, service } = setup();
      adapter.parseEvent.mockImplementation(() => {
        throw Object.assign(new Error('bad'), { code: ERROR_CODE.PAYMENT_WEBHOOK_INVALID });
      });
      await expect(service.handleWebhook(Buffer.from('{}'), 'sig')).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_WEBHOOK_INVALID,
      });
    });

    it('answers quietly for a payment it does not know', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.SUCCEEDED));
      dao.payments.getByProviderRef.mockResolvedValue(undefined);
      await expect(service.handleWebhook(Buffer.from('{}'), 'sig')).resolves.toBeUndefined();
      expect(dao.payments.transition).not.toHaveBeenCalled();
    });

    it('on success only marks the payment and writes the event, in one transaction', async () => {
      const { dao, database, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.SUCCEEDED));
      await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(database.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING, PAYMENT_STATUS.FAILED, PAYMENT_STATUS.EXPIRED],
        PAYMENT_STATUS.SUCCEEDED,
        WORKER,
        TRANSACTION,
      );
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]);
      expect(dao.orders.transition).not.toHaveBeenCalled();
      expect(adapter.refund).not.toHaveBeenCalled();
    });

    it('writes nothing the second time the same notification arrives', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.SUCCEEDED));
      dao.payments.transition.mockResolvedValue(false);
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.outboxEvents.add).not.toHaveBeenCalled();
    });

    it('on failure marks the payment failed and says so', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.FAILED));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING],
        PAYMENT_STATUS.FAILED,
        WORKER,
        TRANSACTION,
      );
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_FAILED]);
    });

    it('ends a payment we cancelled without announcing it', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.CANCELED));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING],
        PAYMENT_STATUS.EXPIRED,
        WORKER,
        TRANSACTION,
      );
      expect(dao.outboxEvents.add).not.toHaveBeenCalled();
    });

    it('passes on that the bank step started, changing nothing', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.ACTION_REQUIRED));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.transition).not.toHaveBeenCalled();
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED]);
    });

    it('says the money went back, once', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(say(PAYMENT_EVENT.REFUNDED));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED]);

      dao.outboxEvents.add.mockClear();
      dao.payments.transition.mockResolvedValue(false);
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(eventTypes(dao)).toEqual([]);
    });
  });

  describe('getForOrder', () => {
    it('shows the payment of your own order, without the secret', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      const shown = await service.getForOrder(USER, 10);
      expect(shown).toMatchObject({ id: 40, status: PAYMENT_STATUS.PENDING, currency: 'INR' });
      expect(shown).not.toHaveProperty('clientSecret');
    });

    it('reports a missing payment', async () => {
      const { service } = setup();
      await expect(service.getForOrder(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_NOT_FOUND,
      });
    });
  });

  describe('list', () => {
    it('pages your payments with their currency and date', async () => {
      const { dao, service } = setup();
      dao.payments.getByUser.mockResolvedValue([payment(), payment({ id: 41 })]);
      dao.payments.countByUser.mockResolvedValue(5);
      const page = await service.list(USER, 2, 0);
      expect(dao.payments.getByUser).toHaveBeenCalledWith(USER, 2, 0);
      expect(page).toMatchObject({ total: 5, limit: 2, offset: 0 });
      expect(page.items.map((item) => item.id)).toEqual([40, 41]);
      expect(page.items[0]).toMatchObject({ currency: 'INR' });
      expect(page.items[0]).not.toHaveProperty('clientSecret');
    });

    it('is empty for someone who has not paid yet', async () => {
      const { service } = setup();
      expect(await service.list(USER)).toMatchObject({ items: [], total: 0 });
    });
  });

  describe('saved cards and the customer', () => {
    it('attaches the customer to the payment and offers to save a new card', async () => {
      const { adapter, service } = setup();
      const started = await service.start(USER, 10);
      expect(adapter.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({ customerRef: 'cus_1' }),
      );
      expect(adapter.createCustomerSession).toHaveBeenCalledWith('cus_1');
      expect(started.customerSessionSecret).toBe('cuss_secret');
    });

    it('creates the provider customer the first time and remembers it', async () => {
      const { dao, adapter, service } = setup();
      dao.integrationUserMappings.getByUser.mockResolvedValue(undefined);
      await service.start(USER, 10);
      expect(adapter.ensureCustomer).toHaveBeenCalledWith(USER, undefined);
      expect(dao.integrationUserMappings.add).toHaveBeenCalledWith(
        expect.objectContaining({ userIdentityId: USER, providerRef: 'cus_new' }),
      );
    });

    it('onboards the user again when the customer was deleted at the provider', async () => {
      const { dao, adapter, service } = setup();
      dao.integrationUserMappings.getByUser
        .mockResolvedValueOnce({ id: 5, providerRef: 'cus_gone' })
        .mockResolvedValueOnce({ id: 5, providerRef: 'cus_gone' })
        .mockResolvedValue(undefined);
      adapter.createPayment
        .mockRejectedValueOnce(new PaymentCustomerMissingError())
        .mockResolvedValue({ providerRef: 'pi_1', clientSecret: 'secret' });
      adapter.ensureCustomer.mockResolvedValue('cus_fresh');
      const started = await service.start(USER, 10);
      expect(dao.integrationUserMappings.delete).toHaveBeenCalledWith(5, USER);
      expect(adapter.ensureCustomer).toHaveBeenCalledWith(USER, 'cus_gone');
      expect(dao.integrationUserMappings.add).toHaveBeenCalledWith(
        expect.objectContaining({ providerRef: 'cus_fresh' }),
      );
      expect(adapter.createPayment).toHaveBeenLastCalledWith(
        expect.objectContaining({ customerRef: 'cus_fresh' }),
      );
      expect(started.clientSecret).toBe('secret');
    });

    it('says the provider is unavailable when the new customer is gone as well', async () => {
      const { dao, adapter, service } = setup();
      dao.integrationUserMappings.getByUser.mockResolvedValue(undefined);
      adapter.createPayment.mockRejectedValue(new PaymentCustomerMissingError());
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE,
      });
    });

    it('lists no cards and forgets the customer when it was deleted at the provider', async () => {
      const { dao, adapter, service } = setup();
      dao.integrationUserMappings.getByUser.mockResolvedValue({ id: 5, providerRef: 'cus_gone' });
      adapter.listMethods.mockRejectedValue(new PaymentCustomerMissingError());
      expect(await service.listMethods(USER)).toEqual({ items: [] });
      expect(dao.integrationUserMappings.delete).toHaveBeenCalledWith(5, USER);
    });

    it('lists no cards for someone who has never paid, without calling the provider', async () => {
      const { dao, adapter, service } = setup();
      dao.integrationUserMappings.getByUser.mockResolvedValue(undefined);
      expect(await service.listMethods(USER)).toEqual({ items: [] });
      expect(adapter.listMethods).not.toHaveBeenCalled();
    });

    it('lists the saved cards of the customer', async () => {
      const { adapter, service } = setup();
      const card = { id: 'pm_1', brand: 'visa', last4: '4242', expiryMonth: 4, expiryYear: 2036 };
      adapter.listMethods.mockResolvedValue([card]);
      expect(await service.listMethods(USER)).toEqual({ items: [card] });
      expect(adapter.listMethods).toHaveBeenCalledWith('cus_1');
    });
  });

  describe('webhook announcements', () => {
    it('tells those watching when the webhook settles the payment', async () => {
      const { dao, adapter, feed, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.SUCCEEDED, providerRef: 'pi_1' });
      dao.payments.getByProviderRef.mockResolvedValue(payment());
      dao.payments.getById.mockResolvedValue(payment({ status: PAYMENT_STATUS.SUCCEEDED }));
      const published = jest.spyOn(feed, 'publish');
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(published).toHaveBeenCalledWith(10);
    });
  });

  describe('notification events', () => {
    it('records that the payment started, in the same transaction as the payment', async () => {
      const { dao, service } = setup();
      await service.start(USER, 10);
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_INITIATED]);
      expect(dao.outboxEvents.add).toHaveBeenCalledWith(
        expect.objectContaining({ resourceId: 10 }),
        TRANSACTION,
      );
    });

    it('does not announce the same payment starting again', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      await service.start(USER, 10);
      expect(eventTypes(dao)).toEqual([]);
    });
  });
});
