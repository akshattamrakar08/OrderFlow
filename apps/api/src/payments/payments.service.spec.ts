import { INTEGRATION_PROVIDER, ORDER_STATUS, OUTBOX_EVENT_TYPE, PAYMENT_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { ENV_VAR } from '../common/enums/runtime.enum';
import { PAYMENT_EVENT } from './enums/payments.enum';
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

function setup() {
  const dao = {
    orders: {
      getById: jest.fn().mockResolvedValue({
        id: 10,
        userIdentityId: USER,
        status: ORDER_STATUS.PENDING,
        totalAmount: 1_250,
        currencyId: 3,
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
  const service = new PaymentsService(
    database as never,
    config as never,
    adapter as never,
    actors as never,
  );
  return { dao, database, adapter, service };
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
      expect(row.idempotencyKey).toBe('payment-order-10');
      expect(row.expiresAt.getTime()).toBeGreaterThan(Date.now() + 299_000);
      expect(adapter.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({
          amount: 1_250,
          currency: 'inr',
          description: 'OrderFlow order 10',
          idempotencyKey: 'payment-order-10',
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
});
