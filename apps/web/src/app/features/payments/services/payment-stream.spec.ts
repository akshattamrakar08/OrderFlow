import { TestBed } from '@angular/core/testing';
import { PAYMENT_STATUS } from '../enums/payment.enum';
import { PaymentStream } from './payment-stream';

class FakeSource {
  static last: FakeSource;
  onmessage?: (message: { data: string }) => void;
  closed = false;
  constructor(
    readonly url: string,
    readonly options: { withCredentials: boolean },
  ) {
    FakeSource.last = this;
  }
  close(): void {
    this.closed = true;
  }
}

describe('PaymentStream', () => {
  beforeEach(() => vi.stubGlobal('EventSource', FakeSource));
  afterEach(() => vi.unstubAllGlobals());

  it('follows the server push, and closes once the payment is final', () => {
    const seen: PAYMENT_STATUS[] = [];
    let done = false;
    TestBed.inject(PaymentStream)
      .watch('5')
      .subscribe({ next: (status) => seen.push(status), complete: () => (done = true) });
    const source = FakeSource.last;
    expect(source.url).toBe('/payments/order/5/events');
    expect(source.options.withCredentials).toBe(true);

    source.onmessage?.({ data: '{"status":"PENDING"}' });
    expect(done).toBe(false);
    source.onmessage?.({ data: '{"status":"SUCCEEDED"}' });
    expect(seen).toEqual([PAYMENT_STATUS.PENDING, PAYMENT_STATUS.SUCCEEDED]);
    expect(done).toBe(true);
    expect(source.closed).toBe(true);
  });

  it('closes the connection when the screen stops listening', () => {
    const subscription = TestBed.inject(PaymentStream).watch('5').subscribe();
    subscription.unsubscribe();
    expect(FakeSource.last.closed).toBe(true);
  });
});
