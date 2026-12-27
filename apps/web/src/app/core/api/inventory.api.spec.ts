import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InventoryApi } from './inventory.api';

describe('InventoryApi', () => {
  let api: InventoryApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(InventoryApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists a page with GET and the paging query', () => {
    api.list(20, 40).subscribe();
    const request = http.expectOne('/inventory?limit=20&offset=40');
    expect(request.request.method).toBe('GET');
  });

  it('gets one item by id', () => {
    api.get('30000000000007').subscribe();
    expect(http.expectOne('/inventory/30000000000007').request.method).toBe('GET');
  });

  it('adds with POST', () => {
    api.add({ sku: 'A-1', name: 'Mug', quantity: 3 }).subscribe();
    const request = http.expectOne('/inventory');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ sku: 'A-1', name: 'Mug', quantity: 3 });
  });

  it('updates with POST to the update path', () => {
    api.update('7', { quantity: 9 }).subscribe();
    const request = http.expectOne('/inventory/update/7');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ quantity: 9 });
  });

  it('removes with POST to the delete path', () => {
    api.delete('7').subscribe();
    expect(http.expectOne('/inventory/delete/7').request.method).toBe('POST');
  });
});
