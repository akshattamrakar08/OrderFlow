import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideRouter(routes),
        provideHttpClient(),
        provideHttpClientTesting(),
        MessageService,
        ConfirmationService,
      ],
    }).compileComponents();
  });

  it('renders the shell with the navigation for a signed-in customer', async () => {
    const fixture = TestBed.createComponent(App);
    const navigation = TestBed.inject(Router).navigateByUrl('/');
    const http = TestBed.inject(HttpTestingController);
    (await vi.waitFor(() => http.expectOne('/customers/me'))).flush({
      id: '1',
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
    });
    await navigation;
    await fixture.whenStable();

    const links = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav a'),
      (link) => link.textContent?.trim(),
    );
    expect(links).toEqual(['Overview', 'Profile', 'Addresses', 'Orders', 'Inventory', 'Payments']);
  });

  it('sends a signed-out visitor to the login page', async () => {
    const fixture = TestBed.createComponent(App);
    const router = TestBed.inject(Router);
    const navigation = router.navigateByUrl('/addresses');
    const http = TestBed.inject(HttpTestingController);
    const unauthorized = { status: 401, statusText: 'Unauthorized' };
    (await vi.waitFor(() => http.expectOne('/customers/me'))).flush(null, unauthorized);
    await navigation;
    await fixture.whenStable();

    expect(router.url).toContain('/login');
    expect(router.url).toContain('returnUrl=%2Faddresses');
  });
});
