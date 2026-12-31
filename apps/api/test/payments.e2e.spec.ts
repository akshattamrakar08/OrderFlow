import { HttpStatus } from '@nestjs/common';
import { ERROR_CODE } from '@utility/errors';
import request from 'supertest';
import { createTestApp, TestApp } from './support/create-test-app';

describe('payments (e2e)', () => {
  let testApp: TestApp;

  beforeAll(async () => {
    testApp = await createTestApp();
  });

  afterAll(() => testApp.app.close());

  it('starting a payment needs a signed-in user', async () => {
    const response = await request(testApp.app.getHttpServer())
      .post('/payments')
      .send({ orderId: '1' });
    expect(response.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it('opens the webhook route to the provider, and refuses a call without a valid signature', async () => {
    const server = testApp.app.getHttpServer();
    const unsigned = await request(server).post('/payments/webhooks/stripe').send({});
    expect(unsigned.status).toBe(HttpStatus.BAD_REQUEST);
    expect((unsigned.body as { code: number }).code).toBe(ERROR_CODE.PAYMENT_WEBHOOK_INVALID);

    const forged = await request(server)
      .post('/payments/webhooks/stripe')
      .set('stripe-signature', 't=1,v1=abc')
      .set('content-type', 'application/json')
      .send('{"id":"evt_1"}');
    expect(forged.status).toBe(HttpStatus.BAD_REQUEST);
    expect((forged.body as { code: number }).code).toBe(ERROR_CODE.PAYMENT_WEBHOOK_INVALID);
  });
});
