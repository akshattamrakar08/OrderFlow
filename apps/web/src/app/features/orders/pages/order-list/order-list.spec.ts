import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderList } from './order-list';

describe('OrderList', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('shows each order with its status and total', async () => {
    const fixture = TestBed.createComponent(OrderList);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/orders?limit=20&offset=0')
      .flush({
        items: [
          { id: '1', status: 'PENDING', totalAmount: '4897', createdAt: '2026-12-29T08:00:00Z' },
        ],
        total: 1,
        limit: 20,
        offset: 0,
      });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Awaiting payment');
    expect(text).toContain('48.97');
  });
});
