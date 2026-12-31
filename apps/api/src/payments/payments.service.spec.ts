import { INTEGRATION_PROVIDER, ORDER_STATUS, OUTBOX_EVENT_TYPE, PAYMENT_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { PAYMENT_EVENT } from './enums/payments.enum';
import { PaymentStatusFeed } from './payment-status-feed.service';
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
    orderItems: {
      getByOrderId: jest.fn().mockResolvedValue([
        { productId: 1, quantity: 2 },
        { productId: 2, quantity: 1 },
      ]),
    },
    inventory: {
      getByIds: jest.fn().mockResolvedValue([
        { id: 1, available: 10, version: 4 },
        { id: 2, available: 10, version: 9 },
      ]),
      reserve: jest.fn().mockResolvedValue(true),
      release: jest.fn().mockResolvedValue(true),
      sell: jest.fn().mockResolvedValue(true),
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
      getExpired: jest.fn().mockResolvedValue([]),
      getByStatus: jest.fn().mockResolvedValue([]),
      getByUser: jest.fn().mockResolvedValue([]),
      countByUser: jest.fn().mockResolvedValue(0),
    },
    integrationUserMappings: {
      getByUser: jest.fn().mockResolvedValue({ providerRef: 'cus_1' }),
      add: jest.fn().mockResolvedValue({}),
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
      reservationTtlSeconds: 300,
      secrets: { [ENV_VAR.STRIPE_PUBLISHABLE_KEY]: 'pk_test_x' },
    },
  };
  const actors = { getActorId: jest.fn().mockResolvedValue(WORKER) };
  const feed = new PaymentStatusFeed();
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
    it('holds each item at the version it read, records the payment and returns the client secret', async () => {
      const { dao, adapter, service } = setup();
      const started = await service.start(USER, 10);

      expect(dao.inventory.reserve).toHaveBeenCalledWith(1, 2, 4, USER, TRANSACTION);
      expect(dao.inventory.reserve).toHaveBeenCalledWith(2, 1, 9, USER, TRANSACTION);
      const row = dao.payments.add.mock.calls[0][0] as { expiresAt: Date; idempotencyKey: string };
      expect(row.idempotencyKey).toBe(`payment-order-10-${ORDER_CREATED_AT.getTime()}`);
      expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 299_000);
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

    it('refuses when stock cannot cover the order, holding nothing', async () => {
      const { dao, service } = setup();
      dao.inventory.getByIds.mockResolvedValue([
        { id: 1, available: 1, version: 4 },
        { id: 2, available: 10, version: 9 },
      ]);
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
      });
      expect(dao.payments.add).not.toHaveBeenCalled();
    });

    it('reads again and holds again when the stock row changed in between', async () => {
      const { dao, service } = setup();
      dao.inventory.reserve.mockResolvedValueOnce(false).mockResolvedValue(true);
      await service.start(USER, 10);
      expect(dao.inventory.getByIds).toHaveBeenCalledTimes(2);
      expect(dao.payments.add).toHaveBeenCalledTimes(1);
    });

    it('gives up with a conflict when the stock keeps changing', async () => {
      const { dao, service } = setup();
      dao.inventory.reserve.mockResolvedValue(false);
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_STOCK_CHANGED,
      });
      expect(dao.payments.add).not.toHaveBeenCalled();
    });

    it('keeps the payment and its hold when the provider is down, and retries it next time', async () => {
      const { dao, adapter, service } = setup();
      adapter.createPayment.mockRejectedValueOnce(new Error('network'));
      await expect(service.start(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_PROVIDER_UNAVAILABLE,
      });

      dao.payments.getByOrderId.mockResolvedValue(payment({ providerRef: null }));
      const retried = await service.start(USER, 10);
      expect(retried.clientSecret).toBe('secret_1');
      expect(dao.inventory.reserve).toHaveBeenCalledTimes(2);
    });

    it('returns the same payment and a fresh secret when started again in time', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      const again = await service.start(USER, 10);
      expect(again.clientSecret).toBe('secret_again');
      expect(dao.inventory.reserve).not.toHaveBeenCalled();
    });

    it('says the time has run out once the hold is over', async () => {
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
    const succeeded = { type: PAYMENT_EVENT.SUCCEEDED, providerRef: 'pi_1' };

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
      adapter.parseEvent.mockReturnValue(succeeded);
      dao.payments.getByProviderRef.mockResolvedValue(undefined);
      await expect(service.handleWebhook(Buffer.from('{}'), 'sig')).resolves.toBeUndefined();
      expect(dao.payments.transition).not.toHaveBeenCalled();
    });

    it('on success sells the held stock, confirms the order and records the events in one transaction', async () => {
      const { dao, database, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(succeeded);
      await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(database.runInTransaction).toHaveBeenCalledTimes(1);
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING],
        PAYMENT_STATUS.SUCCEEDED,
        WORKER,
        TRANSACTION,
      );
      expect(dao.inventory.sell).toHaveBeenCalledWith(1, 2, WORKER, TRANSACTION);
      expect(dao.orders.transition).toHaveBeenCalledWith(
        10,
        [ORDER_STATUS.PENDING],
        ORDER_STATUS.CONFIRMED,
        WORKER,
        TRANSACTION,
      );
      expect(eventTypes(dao)).toEqual([
        OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED,
        OUTBOX_EVENT_TYPE.ORDER_CONFIRMED,
      ]);
      expect(adapter.refund).not.toHaveBeenCalled();
    });

    it('does nothing the second time the same notification arrives', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(succeeded);
      dao.payments.transition.mockResolvedValue(false);
      dao.payments.getById.mockResolvedValue(payment({ status: PAYMENT_STATUS.SUCCEEDED }));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.inventory.sell).not.toHaveBeenCalled();
      expect(adapter.refund).not.toHaveBeenCalled();
      expect(dao.outboxEvents.add).not.toHaveBeenCalled();
    });

    it('refunds a payment that succeeded after its time ran out', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(succeeded);
      dao.payments.transition.mockResolvedValueOnce(false).mockResolvedValue(true);
      dao.payments.getById.mockResolvedValue(payment({ status: PAYMENT_STATUS.EXPIRED }));
      await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.EXPIRED, PAYMENT_STATUS.FAILED],
        PAYMENT_STATUS.REFUND_PENDING,
        WORKER,
      );
      expect(adapter.refund).toHaveBeenCalledWith('pi_1', 'refund-payment-40');
      expect(dao.payments.transition).toHaveBeenLastCalledWith(
        40,
        [PAYMENT_STATUS.REFUND_PENDING],
        PAYMENT_STATUS.REFUNDED,
        WORKER,
        TRANSACTION,
      );
      expect(dao.inventory.sell).not.toHaveBeenCalled();
    });

    it('refunds and cancels when the held stock turns out to be gone at sale time', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(succeeded);
      dao.inventory.sell.mockResolvedValue(false);
      dao.payments.getById.mockResolvedValue(payment());
      await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(dao.orders.transition).toHaveBeenCalledWith(
        10,
        [ORDER_STATUS.PENDING],
        ORDER_STATUS.CANCELLED,
        WORKER,
        TRANSACTION,
      );
      expect(adapter.refund).toHaveBeenCalledWith('pi_1', 'refund-payment-40');
    });

    it('keeps a refund pending, to be retried, when the provider refuses it', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue(succeeded);
      dao.payments.transition.mockResolvedValueOnce(false).mockResolvedValue(true);
      dao.payments.getById.mockResolvedValue(payment({ status: PAYMENT_STATUS.EXPIRED }));
      adapter.refund.mockRejectedValue(new Error('down'));
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.transition).not.toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.REFUND_PENDING],
        PAYMENT_STATUS.REFUNDED,
        WORKER,
        TRANSACTION,
      );

      dao.payments.getByStatus.mockResolvedValue([
        payment({ status: PAYMENT_STATUS.REFUND_PENDING }),
      ]);
      adapter.refund.mockResolvedValue(undefined);
      await expect(service.retryRefunds()).resolves.toBe(1);
      expect(dao.payments.transition).toHaveBeenLastCalledWith(
        40,
        [PAYMENT_STATUS.REFUND_PENDING],
        PAYMENT_STATUS.REFUNDED,
        WORKER,
        TRANSACTION,
      );
    });

    it('on failure gives the stock back and cancels the order', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.FAILED, providerRef: 'pi_1' });
      await service.handleWebhook(Buffer.from('{}'), 'sig');

      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING],
        PAYMENT_STATUS.FAILED,
        WORKER,
        TRANSACTION,
      );
      expect(dao.inventory.release).toHaveBeenCalledWith(1, 2, WORKER, TRANSACTION);
      expect(eventTypes(dao)).toEqual([
        OUTBOX_EVENT_TYPE.PAYMENT_FAILED,
        OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
      ]);
    });

    it('does not release stock twice for a repeated failure', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.CANCELED, providerRef: 'pi_1' });
      dao.payments.transition.mockResolvedValue(false);
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.inventory.release).not.toHaveBeenCalled();
    });

    it('marks a refund as done when the provider confirms it', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.REFUNDED, providerRef: 'pi_1' });
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.REFUND_PENDING],
        PAYMENT_STATUS.REFUNDED,
        WORKER,
        TRANSACTION,
      );
    });
  });

  describe('expireDue', () => {
    it('does nothing when nothing is due', async () => {
      const { adapter, service } = setup();
      await expect(service.expireDue()).resolves.toBe(0);
      expect(adapter.cancel).not.toHaveBeenCalled();
    });

    it('cancels the provider payment, lets go of the stock and cancels the order', async () => {
      const { dao, adapter, service } = setup();
      dao.payments.getExpired.mockResolvedValue([payment({ expiresAt: PAST })]);
      await expect(service.expireDue()).resolves.toBe(1);

      expect(adapter.cancel).toHaveBeenCalledWith('pi_1');
      expect(dao.payments.transition).toHaveBeenCalledWith(
        40,
        [PAYMENT_STATUS.PENDING],
        PAYMENT_STATUS.EXPIRED,
        WORKER,
        TRANSACTION,
      );
      expect(dao.inventory.release).toHaveBeenCalledTimes(2);
      expect(eventTypes(dao)).toEqual([
        OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED,
        OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
      ]);
    });

    it('still lets go of the stock when the provider cannot cancel', async () => {
      const { dao, adapter, service } = setup();
      dao.payments.getExpired.mockResolvedValue([payment({ expiresAt: PAST })]);
      adapter.cancel.mockRejectedValue(new Error('already paid'));
      await service.expireDue();
      expect(dao.inventory.release).toHaveBeenCalledTimes(2);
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
      expect(adapter.ensureCustomer).toHaveBeenCalledWith(USER);
      expect(dao.integrationUserMappings.add).toHaveBeenCalledWith(
        expect.objectContaining({ userIdentityId: USER, providerRef: 'cus_new' }),
      );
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
      expect(published).toHaveBeenCalledWith(10, PAYMENT_STATUS.SUCCEEDED);
    });
  });

  describe('watchStatus', () => {
    const collect = async (service: PaymentsService) => {
      const seen: PAYMENT_STATUS[] = [];
      const stream = await service.watchStatus(USER, 10);
      return {
        seen,
        done: new Promise<void>((resolve) =>
          stream.subscribe({ next: (s) => seen.push(s), complete: resolve }),
        ),
      };
    };

    it('says the current status and ends at once when it is already final', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment({ status: PAYMENT_STATUS.SUCCEEDED }));
      const { seen, done } = await collect(service);
      await done;
      expect(seen).toEqual([PAYMENT_STATUS.SUCCEEDED]);
    });

    it('pushes the change the webhook makes and then ends', async () => {
      const { dao, feed, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      const { seen, done } = await collect(service);
      feed.publish(10, PAYMENT_STATUS.SUCCEEDED);
      await done;
      expect(seen).toEqual([PAYMENT_STATUS.PENDING, PAYMENT_STATUS.SUCCEEDED]);
    });

    it('does not show it to someone else or for an order without a payment', async () => {
      const { service } = setup();
      await expect(service.watchStatus(USER, 10)).rejects.toMatchObject({
        code: ERROR_CODE.PAYMENT_NOT_FOUND,
      });
      await expect(service.watchStatus(USER + 1, 10)).rejects.toMatchObject({
        code: ERROR_CODE.ORDER_NOT_FOUND,
      });
    });
  });

  describe('notification events', () => {
    it('records that the payment started, in the same transaction as the payment', async () => {
      const { dao, service } = setup();
      await service.start(USER, 10);
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_INITIATED]);
      expect(dao.outboxEvents.add).toHaveBeenCalledWith(
        expect.objectContaining({ aggregateId: 10 }),
        TRANSACTION,
      );
    });

    it('says why the order was cancelled, so the email can', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.FAILED, providerRef: 'pi_1' });
      dao.payments.getByProviderRef.mockResolvedValue(payment());
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      const cancelled = dao.outboxEvents.add.mock.calls
        .map(([row]) => row as { type: string; payload: object })
        .find((row) => row.type === OUTBOX_EVENT_TYPE.ORDER_CANCELLED);
      expect(cancelled?.payload).toMatchObject({ orderId: '10', reason: 'PAYMENT_FAILED' });
    });

    it('does not announce the same payment starting again', async () => {
      const { dao, service } = setup();
      dao.payments.getByOrderId.mockResolvedValue(payment());
      await service.start(USER, 10);
      expect(eventTypes(dao)).toEqual([]);
    });

    it('says the money went back, once, when the refund is recorded', async () => {
      const { dao, adapter, service } = setup();
      adapter.parseEvent.mockReturnValue({ type: PAYMENT_EVENT.REFUNDED, providerRef: 'pi_1' });
      dao.payments.getByProviderRef.mockResolvedValue(payment());
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(eventTypes(dao)).toEqual([OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED]);

      dao.outboxEvents.add.mockClear();
      dao.payments.transition.mockResolvedValue(false);
      await service.handleWebhook(Buffer.from('{}'), 'sig');
      expect(eventTypes(dao)).toEqual([]);
    });
  });
});
