import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Customer } from '../interfaces/account.interface';
import { Session } from './session';

const CUSTOMER: Customer = {
  id: '90000000000001',
  status: 'ACTIVE',
  email: 'ada@example.com',
  phoneNumber: null,
  fullName: 'Ada Lovelace',
  dateOfBirth: null,
  locale: null,
  currencyCode: null,
  timeZone: null,
  marketingOptIn: false,
  notifyByEmail: true,
  notifyBySms: false,
};

describe('Session', () => {
  let session: Session;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    session = TestBed.inject(Session);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('signs in, then loads the customer', () => {
    session.login({ identifier: 'ada@example.com', password: 'secret-password' }).subscribe();
    http.expectOne('/auth/login').flush({ expiresInSeconds: 3600 });
    http.expectOne('/customers/me').flush(CUSTOMER);

    expect(session.signedIn()).toBe(true);
    expect(session.displayName()).toBe('Ada Lovelace');
  });

  it('restores a session from the cookie once', async () => {
    const first = session.restore();
    const second = session.restore();
    http.expectOne('/customers/me').flush(CUSTOMER);
    await Promise.all([first, second]);
    expect(session.signedIn()).toBe(true);
  });

  it('stays signed out when there is no session', async () => {
    const restored = session.restore();
    http.expectOne('/customers/me').flush(null, { status: 401, statusText: 'Unauthorized' });
    await restored;
    expect(session.signedIn()).toBe(false);
  });

  it('forgets the customer on sign out even if the call fails', async () => {
    session.customer.set(CUSTOMER);
    const done = session.logout().catch(() => undefined);
    http.expectOne('/auth/logout').flush(null, { status: 500, statusText: 'Server Error' });
    await done;
    expect(session.signedIn()).toBe(false);
  });
});
