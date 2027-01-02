import { TestBed } from '@angular/core/testing';
import { ORDER_STATUS } from '../enums/order.enum';
import { PAYMENT_STATUS } from '../../payments/enums/payment.enum';
import { OrderUpdate } from '../interfaces/order.interface';
import { OrderUpdates } from './order-updates';

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  closed = false;
  onopen?: () => void;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(data);
  }
  close(): void {
    this.closed = true;
  }
}

const update = (orderStatus: string, paymentStatus: string | null, orderId = '5') =>
  JSON.stringify({ type: 'ORDER_UPDATE', orderId, orderStatus, paymentStatus });

describe('OrderUpdates', () => {
  beforeEach(() => {
    FakeSocket.all = [];
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeSocket);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('asks to watch the order once connected, and passes on each change', () => {
    const seen: OrderUpdate[] = [];
    TestBed.inject(OrderUpdates)
      .watch('5')
      .subscribe((value) => seen.push(value));
    const socket = FakeSocket.all[0];
    expect(socket.url).toMatch(/^ws:\/\/.+\/ws$/);
    socket.onopen?.();
    expect(JSON.parse(socket.sent[0])).toEqual({ action: 'watch', orderId: '5' });
    socket.onmessage?.({ data: update('PENDING', 'PENDING') });
    socket.onmessage?.({ data: update('CANCELLED', 'EXPIRED') });
    expect(seen.map((s) => [s.orderStatus, s.paymentStatus])).toEqual([
      [ORDER_STATUS.PENDING, PAYMENT_STATUS.PENDING],
      [ORDER_STATUS.CANCELLED, PAYMENT_STATUS.EXPIRED],
    ]);
  });

  it('ignores news about another order', () => {
    const seen: OrderUpdate[] = [];
    TestBed.inject(OrderUpdates)
      .watch('5')
      .subscribe((value) => seen.push(value));
    FakeSocket.all[0].onmessage?.({ data: update('CONFIRMED', 'SUCCEEDED', '6') });
    expect(seen).toEqual([]);
  });

  it('fails when the server says the order cannot be followed', () => {
    let failure: Error | undefined;
    TestBed.inject(OrderUpdates)
      .watch('5')
      .subscribe({ error: (error: Error) => (failure = error) });
    FakeSocket.all[0].onmessage?.({ data: JSON.stringify({ type: 'ERROR', code: 6001 }) });
    expect(failure?.message).toContain('6001');
  });

  it('opens the connection again after it drops, and asks again', () => {
    TestBed.inject(OrderUpdates).watch('5').subscribe();
    FakeSocket.all[0].onclose?.();
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    FakeSocket.all[1].onopen?.();
    expect(JSON.parse(FakeSocket.all[1].sent[0]).orderId).toBe('5');
  });

  it('closes the connection and stops retrying when nobody listens any more', () => {
    const subscription = TestBed.inject(OrderUpdates).watch('5').subscribe();
    subscription.unsubscribe();
    expect(FakeSocket.all[0].closed).toBe(true);
    FakeSocket.all[0].onclose?.();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all).toHaveLength(1);
  });
});
