import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OrderDetail } from './order-detail';

describe('OrderDetail', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it('shows the items, including one that was removed', async () => {
    const fixture = TestBed.createComponent(OrderDetail);
    fixture.componentRef.setInput('id', '1');
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/orders/1')
      .flush({
        id: '1',
        status: 'PENDING',
        totalAmount: '1000',
        createdAt: '2026-12-29T08:00:00Z',
        items: [{ productId: '9', name: null, quantity: 2, unitPrice: '500' }],
      });
    await fixture.whenStable();
    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).toContain('Awaiting payment');
    expect(text).toContain('Item no longer available');
    expect(text).toContain('10.00');
  });
});
