import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PaymentList } from './payment-list';

describe('PaymentList', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  async function render(body: object) {
    const fixture = TestBed.createComponent(PaymentList);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/payments?limit=20&offset=0').flush(body);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('lists payments with status, amount and the order they belong to', async () => {
    const page = await render({
      items: [
        {
          id: '7',
          orderId: '1',
          status: 'SUCCEEDED',
          amount: '134900',
          currency: 'INR',
          expiresAt: '2026-12-31T19:50:53Z',
          createdAt: '2026-12-31T19:45:00Z',
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
    });
    expect(page.textContent).toContain('Paid');
    expect(page.textContent).toContain('INR');
    expect(page.textContent).toContain('1,349.00');
    expect(page.textContent).toContain('Order 1');
    expect(page.querySelector('a.row')?.getAttribute('href')).toBe('/orders/1');
  });

  it('says so when there are none', async () => {
    const page = await render({ items: [], total: 0, limit: 20, offset: 0 });
    expect(page.textContent).toContain('No payments yet.');
  });
});
