import { ORDER_STATUS, PAYMENT_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { OrderUpdatesService } from './order-updates.service';

function setup(order: object | undefined, payment: object | undefined) {
  const database = {
    dao: {
      orders: { getById: jest.fn().mockResolvedValue(order) },
      payments: { getByOrderId: jest.fn().mockResolvedValue(payment) },
    },
  };
  const cookies = { readAccessTokenFromHeader: jest.fn() };
  const verifier = { verify: jest.fn().mockResolvedValue({ subject: 'sub' }) };
  const sessions = { resolve: jest.fn().mockResolvedValue({ identityId: 77 }) };
  const service = new OrderUpdatesService(
    database as never,
    cookies as never,
    verifier as never,
    sessions as never,
  );
  return { service, cookies, verifier, sessions };
}

describe('OrderUpdatesService', () => {
  it('gives the order and the payment as two separate statuses', async () => {
    const { service } = setup(
      { id: 5, userIdentityId: 77, status: ORDER_STATUS.CANCELLED },
      { status: PAYMENT_STATUS.FAILED },
    );
    expect(await service.snapshot(77, 5)).toEqual({
      orderId: '5',
      orderStatus: ORDER_STATUS.CANCELLED,
      paymentStatus: PAYMENT_STATUS.FAILED,
    });
  });

  it('has no payment status for an order that has no payment yet', async () => {
    const { service } = setup(
      { id: 5, userIdentityId: 77, status: ORDER_STATUS.PENDING },
      undefined,
    );
    expect(await service.snapshot(77, 5)).toMatchObject({ paymentStatus: null });
  });

  it('says an order of someone else does not exist', async () => {
    const { service } = setup(
      { id: 5, userIdentityId: 99, status: ORDER_STATUS.PENDING },
      undefined,
    );
    await expect(service.snapshot(77, 5)).rejects.toMatchObject({
      code: ERROR_CODE.ORDER_NOT_FOUND,
    });
  });

  it('refuses a connection with no session cookie', async () => {
    const { service, cookies } = setup(undefined, undefined);
    cookies.readAccessTokenFromHeader.mockReturnValue(undefined);
    await expect(service.authenticate('other=1')).rejects.toMatchObject({
      code: ERROR_CODE.AUTH_TOKEN_MISSING,
    });
  });

  it('knows the user behind a valid session cookie', async () => {
    const { service, cookies, verifier } = setup(undefined, undefined);
    cookies.readAccessTokenFromHeader.mockReturnValue('jwt');
    expect(await service.authenticate('orderflow_access=jwt')).toEqual({ identityId: 77 });
    expect(verifier.verify).toHaveBeenCalledWith('jwt');
  });
});
