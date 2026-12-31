import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject } from 'rxjs';
import { PAYMENT_STATUS } from '../../enums/payment.enum';
import { StripeClient, StripeElement } from '../../interfaces/stripe.interface';
import { PaymentStream } from '../../services/payment-stream';
import { StripeLoader } from '../../services/stripe-loader';
import { PaymentPage } from './payment';

const future = () => new Date(Date.now() + 300_000).toISOString();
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

describe('PaymentPage', () => {
  const element: StripeElement = { mount: vi.fn(), destroy: vi.fn() };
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
        expect(text()).toContain('Time left');
      });
    };
    const submit = async () => {
      root.querySelector('form')!.dispatchEvent(new Event('submit'));
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, http, text, root, ready, submit };
  }

  it('starts the payment in one request and shows the card form with the amount', async () => {
    const { http, text, ready } = await open();
    await ready();
    http.expectNone('/payments/order/1');
    expect(text()).toContain('Time left');
    expect(text()).toContain('Pay INR');
    expect(element.mount).toHaveBeenCalledTimes(2);
    expect(elementsOptions).toHaveBeenCalledWith(
      expect.objectContaining({ clientSecret: 'secret', customerSessionClientSecret: 'cuss' }),
    );
  });

  it('waits for the server to push the result after paying, then shows it paid', async () => {
    const { fixture, text, ready, submit } = await open();
    await ready();
    confirmPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await submit();
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.PENDING);
    fixture.detectChanges();
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.SUCCEEDED);
    fixture.detectChanges();
    expect(text()).toContain('Payment received');
  });

  it('keeps the form and shows the card error when Stripe rejects the card', async () => {
    const { text, ready, submit } = await open();
    await ready();
    confirmPayment.mockResolvedValue({ error: { message: 'Your card was declined.' } });
    await submit();
    expect(text()).toContain('Your card was declined.');
    expect(text()).toContain('Time left');
  });

  it('preselects the first saved card and pays with it, without the card form', async () => {
    const { text, root, ready, submit } = await open(undefined, [visa]);
    await ready();
    expect(text()).toContain('Visa ending 4242');
    expect(text()).toContain('Use a new card');
    expect(root.querySelector('.field')).toBeNull();
    confirmPayment.mockResolvedValue({ paymentIntent: { status: 'succeeded' } });
    await submit();
    expect(confirmPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        clientSecret: 'secret',
        confirmParams: expect.objectContaining({ payment_method: 'pm_1' }),
      }),
    );
  });

  it('shows the card form when the customer picks a new card', async () => {
    const { fixture, root, ready } = await open(undefined, [visa]);
    await ready();
    const radios = root.querySelectorAll<HTMLInputElement>('input[type=radio]');
    radios[1].dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('.field').length).toBe(2);
  });

  it('goes straight to waiting when Stripe sends the customer back after 3D Secure', async () => {
    const { fixture, http, text } = await open('succeeded');
    http.expectNone({ method: 'POST', url: '/payments' });
    expect(text()).toContain('Confirming your payment');
    status.next(PAYMENT_STATUS.SUCCEEDED);
    fixture.detectChanges();
    expect(text()).toContain('Payment received');
  });

  it.each([
    [PAYMENT_STATUS.EXPIRED, 'The time to pay ran out'],
    [PAYMENT_STATUS.FAILED, 'Payment did not go through'],
    [PAYMENT_STATUS.SUCCEEDED, 'Payment received'],
  ])('shows an already %s payment as a final result', async (final, words) => {
    const { fixture, http, text } = await open();
    http.expectOne({ method: 'POST', url: '/payments' }).flush(...problem(8003, 409));
    http.expectOne('/payments/order/1').flush(payment(final));
    fixture.detectChanges();
    expect(text()).toContain(words);
  });

  it('shows the expired result when starting says the time ran out', async () => {
    const { fixture, http, text } = await open();
    http.expectOne({ method: 'POST', url: '/payments' }).flush(...problem(8005, 409));
    fixture.detectChanges();
    expect(text()).toContain('The time to pay ran out');
  });
});
