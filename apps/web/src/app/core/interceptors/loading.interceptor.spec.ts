import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Loading } from '../services/loading';
import { loadingInterceptor } from './loading.interceptor';

describe('loadingInterceptor', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([loadingInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  it('is busy for the length of a request', () => {
    const loading = TestBed.inject(Loading);
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(HttpClient).get('/x').subscribe();
    expect(loading.busy()).toBe(true);
    http.expectOne('/x').flush({});
    expect(loading.busy()).toBe(false);
  });

  it('stops being busy when a request fails', () => {
    const loading = TestBed.inject(Loading);
    const http = TestBed.inject(HttpTestingController);
    TestBed.inject(HttpClient)
      .get('/x')
      .subscribe({ error: () => undefined });
    http.expectOne('/x').flush(null, { status: 500, statusText: 'Server Error' });
    expect(loading.busy()).toBe(false);
  });
});
