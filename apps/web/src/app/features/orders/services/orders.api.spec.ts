import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { OrdersApi } from './orders.api';

describe('OrdersApi', () => {
  let api: OrdersApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(OrdersApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a page', () => {
    api.list(20, 0).subscribe();
    expect(http.expectOne('/orders?limit=20&offset=0').request.method).toBe('GET');
  });

  it('gets one order', () => {
    api.get('1').subscribe();
    expect(http.expectOne('/orders/1').request.method).toBe('GET');
  });

  it('places an order with its key', () => {
    api.place([{ productId: '1', quantity: 2 }], 'key-1').subscribe();
    const { request } = http.expectOne('/orders');
    expect(request.method).toBe('POST');
    expect(request.headers.get('Idempotency-Key')).toBe('key-1');
    expect(request.body).toEqual({ items: [{ productId: '1', quantity: 2 }] });
  });
});
