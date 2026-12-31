import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ORDER_STATUS } from '@datastore';
import { ERROR_CODE } from '@utility/errors';
import { OrderResponseDto } from '../src/orders/dto/order.response.dto';
import { OrdersService } from '../src/orders/orders.service';
import { createTestApp } from './support/create-test-app';
import { SIGNED_IN_COOKIE, SIGNED_IN_USER, signedInOverrides } from './support/signed-in';

const VALID = { items: [{ productId: '30000000000001', quantity: 2 }] };

describe('Orders over HTTP', () => {
  let app: INestApplication;
  let server: ReturnType<INestApplication['getHttpServer']>;
  const orders = { add: jest.fn(), get: jest.fn(), list: jest.fn() };

  beforeAll(async () => {
    const testApp = await createTestApp({
      overrides: [...signedInOverrides(), { provide: OrdersService, useValue: orders }],
    });
    app = testApp.app;
    server = app.getHttpServer();
  });

  afterAll(() => app.close());
  beforeEach(() => jest.resetAllMocks());

  const post = (body: object, key = 'key-1') =>
    request(server)
      .post('/orders')
      .set('Cookie', SIGNED_IN_COOKIE)
      .set('Idempotency-Key', key)
      .send(body);

  it('needs a signed-in user', async () => {
    await request(server).post('/orders').send(VALID).expect(401);
    await request(server).get('/orders/1').expect(401);
    expect(orders.add).not.toHaveBeenCalled();
  });

  it('places an order and answers with its id', async () => {
    orders.add.mockResolvedValue(10_000_000_000_000);
    const response = await post(VALID).expect(201);
    expect(response.body).toEqual({ id: '10000000000000', status: true });
    expect(orders.add).toHaveBeenCalledWith(SIGNED_IN_USER.identityId, 'key-1', {
      items: [{ productId: 30_000_000_000_001, quantity: 2 }],
    });
  });

  it('needs an Idempotency-Key', async () => {
    const response = await request(server)
      .post('/orders')
      .set('Cookie', SIGNED_IN_COOKIE)
      .send(VALID)
      .expect(400);
    expect(response.body.code).toBe(ERROR_CODE.VALIDATION_FAILED);
    await post(VALID, 'has spaces').expect(400);
    await post(VALID, 'x'.repeat(129)).expect(400);
    expect(orders.add).not.toHaveBeenCalled();
  });

  const item = VALID.items[0];
  it.each([
    ['no items', { items: [] }],
    ['a product listed twice', { items: [item, item] }],
    ['a zero quantity', { items: [{ ...item, quantity: 0 }] }],
    ['a numeric product id', { items: [{ ...item, productId: 1 }] }],
    ['a price from the client', { items: [{ ...item, unitPrice: '1' }] }],
  ])('rejects %s', async (_name, body) => {
    await post(body).expect(400);
    expect(orders.add).not.toHaveBeenCalled();
  });

  it('lists your own orders and checks the paging query', async () => {
    orders.list.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    await request(server).get('/orders?limit=10').set('Cookie', SIGNED_IN_COOKIE).expect(200);
    expect(orders.list).toHaveBeenCalledWith(SIGNED_IN_USER.identityId, 10, undefined);
    await request(server).get('/orders?limit=101').set('Cookie', SIGNED_IN_COOKIE).expect(400);
  });

  it('shows an order with string ids and amounts', async () => {
    orders.get.mockResolvedValue(
      Object.assign(new OrderResponseDto(), {
        id: 5,
        status: ORDER_STATUS.PENDING,
        totalAmount: 1000,
        currency: 'INR',
        items: [],
        createdAt: new Date('2026-12-29T10:00:00Z'),
      }),
    );
    const response = await request(server)
      .get('/orders/5')
      .set('Cookie', SIGNED_IN_COOKIE)
      .expect(200);
    expect(response.body).toMatchObject({
      id: '5',
      status: 'PENDING',
      totalAmount: '1000',
      currency: 'INR',
    });
    expect(orders.get).toHaveBeenCalledWith(5, SIGNED_IN_USER.identityId);
  });
});
