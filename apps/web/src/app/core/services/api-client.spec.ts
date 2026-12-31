import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiClient } from './api-client';

describe('ApiClient', () => {
  let api: ApiClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pages with limit and offset', () => {
    api.page('/things', 20, 40).subscribe();
    expect(http.expectOne('/things?limit=20&offset=40').request.method).toBe('GET');
  });

  it('adds with a POST and passes headers', () => {
    api.add('/things', { a: 1 }, { 'Idempotency-Key': 'k' }).subscribe();
    const request = http.expectOne('/things');
    expect(request.request.body).toEqual({ a: 1 });
    expect(request.request.headers.get('Idempotency-Key')).toBe('k');
  });

  it('updates and removes through the id routes', () => {
    api.update('/things', '7', { a: 2 }).subscribe();
    expect(http.expectOne('/things/update/7').request.method).toBe('POST');
    api.remove('/things', '7').subscribe();
    expect(http.expectOne('/things/delete/7').request.body).toEqual({});
  });
});
