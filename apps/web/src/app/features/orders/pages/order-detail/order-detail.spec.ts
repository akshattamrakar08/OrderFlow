import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComponentFixture } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { OrderUpdate } from '../../interfaces/order.interface';
import { OrderUpdates } from '../../services/order-updates';
import { OrderDetail } from './order-detail';

const order = (status: string) => ({
  id: '1',
  status,
  totalAmount: '1000',
  createdAt: '2026-12-29T08:00:00Z',
  items: [],
});
const text = (fixture: ComponentFixture<OrderDetail>) =>
  (fixture.nativeElement as HTMLElement).textContent;

describe('OrderDetail', () => {
  let updates: Subject<OrderUpdate>;

  beforeEach(() => {
    updates = new Subject<OrderUpdate>();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: OrderUpdates, useValue: { watch: () => updates.asObservable() } },
      ],
    });
  });

  function open() {
    const fixture = TestBed.createComponent(OrderDetail);
    fixture.componentRef.setInput('id', '1');
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const push = async (orderStatus: string, paymentStatus: string | null) => {
      updates.next({ orderId: '1', orderStatus, paymentStatus } as OrderUpdate);
      await fixture.whenStable();
      fixture.detectChanges();
    };
    return { fixture, http, push };
  }

  it('shows the payment status next to the order status, as two different things', async () => {
    const { fixture, http, push } = open();
    http.expectOne('/orders/1').flush(order('PENDING'));
    await push('PENDING', 'PENDING');
    expect(text(fixture)).toContain('Order: Awaiting payment');
    expect(text(fixture)).toContain('Payment: Awaiting payment');
    await push('CANCELLED', 'FAILED');
    expect(text(fixture)).toContain('Order: Cancelled');
    expect(text(fixture)).toContain('Payment: Payment failed');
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
