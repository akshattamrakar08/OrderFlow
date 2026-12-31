import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { authInterceptor } from './auth.interceptor';
import { Session } from '../services/session';

const UNAUTHORIZED = { status: 401, statusText: 'Unauthorized' };

describe('authInterceptor', () => {
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('refreshes the session once and repeats the request', () => {
    const results: unknown[] = [];
    client.get('/customers/me/addresses').subscribe((value) => results.push(value));

    http.expectOne('/customers/me/addresses').flush(null, UNAUTHORIZED);
    http.expectOne('/auth/refresh').flush({ expiresInSeconds: 3600 });
    http.expectOne('/customers/me/addresses').flush(['ok']);

    expect(results).toEqual([['ok']]);
  });

  it('shares one refresh between parallel requests', () => {
    client.get('/customers/me').subscribe();
    client.get('/customers/me/addresses').subscribe();

    http.expectOne('/customers/me').flush(null, UNAUTHORIZED);
    http.expectOne('/customers/me/addresses').flush(null, UNAUTHORIZED);
    http.expectOne('/auth/refresh').flush({ expiresInSeconds: 3600 });
    http.expectOne('/customers/me').flush({});
    http.expectOne('/customers/me/addresses').flush([]);
  });

  it('does not try to refresh a failed sign-in', () => {
    let status = 0;
    client.post('/auth/login', {}).subscribe({ error: (error) => (status = error.status) });
    http.expectOne('/auth/login').flush(null, UNAUTHORIZED);
    expect(status).toBe(401);
  });

  it('signs out and goes to the login page when the refresh fails', () => {
    const session = TestBed.inject(Session);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    session.customer.set({ id: '1' } as never);
    let status = 0;
    client.get('/customers/me/addresses').subscribe({ error: (error) => (status = error.status) });

    http.expectOne('/customers/me/addresses').flush(null, UNAUTHORIZED);
    http.expectOne('/auth/refresh').flush(null, UNAUTHORIZED);

    expect(status).toBe(401);
    expect(session.signedIn()).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('leaves other errors alone', () => {
    let status = 0;
    client.get('/customers/me').subscribe({ error: (error) => (status = error.status) });
    http.expectOne('/customers/me').flush(null, { status: 500, statusText: 'Server Error' });
    expect(status).toBe(500);
  });
});
