import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PAYMENT_STATUS } from '../../enums/payment.enum';
import { StripeClient, StripeElement } from '../../interfaces/stripe.interface';
import { PaymentStream } from '../../services/payment-stream';
import { StripeLoader } from '../../services/stripe-loader';
import { PaymentPage } from './payment';

const future = () => new Date(Date.now() + 86_400_000).toISOString();
const payment = (status: string) => ({
  id: '7',
  orderId: '1',
  status,
  amount: '1500',
  currency: 'INR',
  expiresAt: future(),
});
const started = {
  ...payment('PENDING'),
  clientSecret: 'secret',
  publishableKey: 'pk_test',
  customerSessionSecret: 'cuss',
};
const visa = { id: 'pm_1', brand: 'visa', last4: '4242', expiryMonth: 12, expiryYear: 2030 };
const problem = (code: number, status: number) =>
  [
    { code, message: 'x', details: [] },
    { status, statusText: 'x' },
  ] as const;
const typed = {
  complete: true,
  value: {
    name: 'Asha Rao',
    address: {
      line1: '1 Test St',
      city: 'Mumbai',
      state: 'MH',
      postal_code: '400001',
      country: 'IN',
    },
  },
};

describe('PaymentPage', () => {
  const getValue = vi.fn();
  const element: StripeElement = { mount: vi.fn(), destroy: vi.fn(), getValue };
  const confirmPayment = vi.fn();
  const elementsOptions = vi.fn();
  const stripe: StripeClient = {
    elements: (options) => {
      elementsOptions(options);
      return { create: () => element };
    },
    confirmPayment,
  };
  let status: Subject<PAYMENT_STATUS>;

  beforeEach(() => {
    vi.clearAllMocks();
    status = new Subject<PAYMENT_STATUS>();
    getValue.mockResolvedValue(typed);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: StripeLoader, useValue: { load: () => Promise.resolve(stripe) } },
        { provide: PaymentStream, useValue: { watch: () => status.asObservable() } },
      ],
    });
  });

  async function open(redirectStatus?: string, saved: object[] = []) {
    const fixture = TestBed.createComponent(PaymentPage);
    fixture.componentRef.setInput('id', '1');
    if (redirectStatus) fixture.componentRef.setInput('redirect_status', redirectStatus);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const root = fixture.nativeElement as HTMLElement;
    const text = () => root.textContent ?? '';
    const ready = async () => {
      http.expectOne({ method: 'POST', url: '/payments' }).flush(started);
      http.expectOne('/payments/methods').flush({ items: saved });
      await vi.waitFor(() => {
        fixture.detectChanges();
        expect(text()).toContain('Pay INR');
      });
    };
    const settled = async () => {
      await fixture.whenStable();
      fixture.detectChanges();
    };
    /** Presses Pay and answers the server's request to hold the stock. */
    const pressPay = async (answer: (request: TestRequest) => void) => {
      root.querySelector('form')!.dispatchEvent(new Event('submit'));
      let request: TestRequest | undefined;
      await vi.waitFor(() => {
        request = http.match({ method: 'POST', url: '/orders/1/attempt-payment' })[0];
        expect(request).toBeDefined();
      });
      answer(request as TestRequest);
      await settled();
    };
    const holds = (request: TestRequest) => request.flush({ status: true });
    const order = async (orderStatus: string) => {
      await vi.waitFor(() =>
        http.expectOne('/orders/1').flush({ id: '1', status: orderStatus, items: [] }),
      );
      await settled();
    };
    return { fixture, http, text, root, ready, settled, pressPay, holds, order };
  }

  it('starts the payment in one request and shows the form with the amount, with no countdown', async () => {
    const { http, text, ready } = await open();
    await ready();
    http.expectNone('/payments/order/1');
    expect(text()).not.toContain('Time left');
    expect(text()).toContain('Pay INR');
    expect(element.mount).toHaveBeenCalledTimes(2);
    expect(elementsOptions).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: 'secret', customerSessionClientSecret: 'cuss' }),
    );
  });

  it('holds the stock first, then sends the card, then waits for the server', async () => {
    const { fixture, text, ready, pressPay, holds, order } = await open();
    await ready();
    confirmPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await pressPay(holds);
    expect(confirmPayment).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.PENDING);
    fixture.detectChanges();
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.SUCCEEDED);
    await order('CONFIRMED');
    expect(text()).toContain('Payment received');
  });

  it('says the item sold out and sends nothing to Stripe when the hold is refused', async () => {
    const { text, ready, pressPay } = await open();
    await ready();
    await pressPay((request) => request.flush(...problem(7001, 409)));
    expect(text()).toContain('just sold out');
    expect(confirmPayment).not.toHaveBeenCalled();
  });

  it('shows how the order ended when the hold says it can no longer be paid', async () => {
    const { http, text, ready, pressPay, settled } = await open();
    await ready();
    await pressPay((request) => request.flush(...problem(8003, 409)));
    http.expectOne('/payments/order/1').flush(payment('EXPIRED'));
    await settled();
    expect(text()).toContain('The hold on your items ran out');
    expect(confirmPayment).not.toHaveBeenCalled();
  });

  it('keeps the form and shows the card error when Stripe rejects the card', async () => {
    const { text, ready, pressPay, holds } = await open();
    await ready();
    confirmPayment.mockResolvedValue({ error: { message: 'Your card was declined.' } });
    await pressPay(holds);
    expect(text()).toContain('Your card was declined.');
    expect(text()).toContain('Pay INR');
  });

  it('preselects the first saved card and pays with it, sending the typed name and address', async () => {
    const { text, root, ready, pressPay, holds } = await open(undefined, [visa]);
    await ready();
    expect(text()).toContain('Visa ending 4242');
    expect(text()).toContain('Use a new card');
    expect(root.querySelectorAll('.field').length).toBe(1);
    confirmPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await pressPay(holds);
    expect(confirmPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        clientSecret: 'secret',
        confirmParams: expect.objectContaining({ payment_method: 'pm_1', shipping: typed.value }),
      }),
    );
  });

  it('asks for the address before holding any stock when paying with a saved card', async () => {
    const { http, text, root, ready, settled } = await open(undefined, [visa]);
    await ready();
    getValue.mockResolvedValue({ ...typed, complete: false });
    root.querySelector('form')!.dispatchEvent(new Event('submit'));
    await settled();
    expect(text()).toContain('Enter your name and address');
    http.expectNone({ method: 'POST', url: '/orders/1/attempt-payment' });
    expect(confirmPayment).not.toHaveBeenCalled();
  });

  it('shows the card form as well as the address when the customer picks a new card', async () => {
    const { fixture, root, ready } = await open(undefined, [visa]);
    await ready();
    const radios = root.querySelectorAll<HTMLInputElement>('input[type=radio]');
    radios[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.field').length).toBe(2);
  });

  it('goes straight to waiting when Stripe sends the customer back after 3D Secure', async () => {
    const { http, text, order } = await open('succeeded');
    http.expectNone({ method: 'POST', url: '/payments' });
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.SUCCEEDED);
    await order('CONFIRMED');
    expect(text()).toContain('Payment received');
  });

  it('explains that the money goes back when the order was cancelled after the payment', async () => {
    const { text, ready, pressPay, holds, order } = await open();
    await ready();
    confirmPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await pressPay(holds);
    status.next(PAYMENT_STATUS.SUCCEEDED);
    await order('CANCELLED');
    expect(text()).toContain('We could not complete your order');
    expect(text()).toContain('sent back');
  });

  it.each([
    [PAYMENT_STATUS.EXPIRED, 'The hold on your items ran out'],
    [PAYMENT_STATUS.FAILED, 'Payment did not go through'],
    [PAYMENT_STATUS.REFUNDED, 'We could not complete your order'],
  ])('shows an already %s payment as a final result', async (final, words) => {
    const { fixture, http, text } = await open();
    http.expectOne({ method: 'POST', url: '/payments' }).flush(...problem(8003, 409));
    http.expectOne('/payments/order/1').flush(payment(final));
    fixture.detectChanges();
    expect(text()).toContain(words);
  });

  it('shows the expired result when starting says the payment window passed', async () => {
    const { fixture, http, text } = await open();
    http.expectOne({ method: 'POST', url: '/payments' }).flush(...problem(8005, 409));
    fixture.detectChanges();
    expect(text()).toContain('The hold on your items ran out');
  });
});
