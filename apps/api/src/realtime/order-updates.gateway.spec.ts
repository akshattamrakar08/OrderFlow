import { createServer, Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { ORDER_STATUS, PAYMENT_STATUS } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import WebSocket from 'ws';
import { OrderUpdatesFeed } from './order-updates.feed';
import { OrderUpdatesGateway } from './order-updates.gateway';

describe('OrderUpdatesGateway', () => {
  let http: Server;
  let gateway: OrderUpdatesGateway;
  let feed: OrderUpdatesFeed;
  let current: { orderStatus: ORDER_STATUS; paymentStatus: PAYMENT_STATUS | null };
  const updates = {
    authenticate: jest.fn(),
    snapshot: jest.fn(),
  };

  const open = (path = '/ws') =>
    new Promise<{ socket: WebSocket; messages: unknown[] }>((resolve, reject) => {
      const socket = new WebSocket(
        `ws://127.0.0.1:${(http.address() as AddressInfo).port}${path}`,
        {
          headers: { cookie: 'orderflow_access=jwt' },
        },
      );
      const messages: unknown[] = [];
      socket.on('message', (data) => messages.push(JSON.parse(data.toString())));
      socket.on('open', () => resolve({ socket, messages }));
      socket.on('error', reject);
    });
  const until = async (test: () => boolean) => {
    const end = Date.now() + 2000;
    while (!test() && Date.now() < end) await new Promise((r) => setTimeout(r, 10));
    expect(test()).toBe(true);
  };

  beforeEach(async () => {
    current = { orderStatus: ORDER_STATUS.PENDING, paymentStatus: PAYMENT_STATUS.PENDING };
    updates.authenticate.mockResolvedValue({ identityId: 77 });
    updates.snapshot.mockImplementation((_actor: number, orderId: number) =>
      orderId === 5
        ? Promise.resolve({ orderId: '5', ...current })
        : Promise.reject(new DomainError(ERROR_CODE.ORDER_NOT_FOUND, 'Order not found')),
    );
    http = createServer();
    await new Promise<void>((resolve) => http.listen(0, '127.0.0.1', resolve));
    feed = new OrderUpdatesFeed();
    gateway = new OrderUpdatesGateway(
      { httpAdapter: { getHttpServer: () => http } } as never,
      updates as never,
      feed,
    );
    gateway.onApplicationBootstrap();
  });

  afterEach(async () => {
    gateway.onModuleDestroy();
    await new Promise((resolve) => http.close(resolve));
    jest.clearAllMocks();
  });

  it('sends the order and payment now, then again each time they change', async () => {
    const { socket, messages } = await open();
    socket.send(JSON.stringify({ action: 'watch', orderId: '5' }));
    await until(() => messages.length === 1);
    expect(messages[0]).toEqual({
      type: 'ORDER_UPDATE',
      orderId: '5',
      orderStatus: ORDER_STATUS.PENDING,
      paymentStatus: PAYMENT_STATUS.PENDING,
    });
    current = { orderStatus: ORDER_STATUS.CANCELLED, paymentStatus: PAYMENT_STATUS.EXPIRED };
    feed.publish(5);
    await until(() => messages.length === 2);
    expect(messages[1]).toMatchObject({
      orderStatus: ORDER_STATUS.CANCELLED,
      paymentStatus: PAYMENT_STATUS.EXPIRED,
    });
    socket.close();
  });

  it("says so, instead of going quiet, when the order is not the user's", async () => {
    const { socket, messages } = await open();
    socket.send(JSON.stringify({ action: 'watch', orderId: '9' }));
    await until(() => messages.length === 1);
    expect(messages[0]).toMatchObject({ type: 'ERROR', code: ERROR_CODE.ORDER_NOT_FOUND });
    socket.close();
  });

  it('ignores what it does not understand', async () => {
    const { socket, messages } = await open();
    socket.send('not json');
    socket.send(JSON.stringify({ action: 'something else' }));
    socket.send(JSON.stringify({ action: 'watch', orderId: '5' }));
    await until(() => messages.length === 1);
    expect(messages).toHaveLength(1);
    socket.close();
  });

  it('refuses a connection that has no valid session', async () => {
    updates.authenticate.mockRejectedValue(new Error('no'));
    await expect(open()).rejects.toThrow(/401/);
  });

  it('stops pushing once the browser has gone', async () => {
    const { socket, messages } = await open();
    socket.send(JSON.stringify({ action: 'watch', orderId: '5' }));
    await until(() => messages.length === 1);
    socket.close();
    await new Promise((r) => setTimeout(r, 50));
    feed.publish(5);
    await new Promise((r) => setTimeout(r, 50));
    expect(updates.snapshot).toHaveBeenCalledTimes(1);
  });
});
