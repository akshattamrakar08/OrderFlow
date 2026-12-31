import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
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
      (fixture.nativeElement as HTMLElement).querySelectorAll('.sidebar nav a'),
      (link) => link.textContent?.trim(),
    );
    expect(links).toEqual(['Overview', 'Orders', 'Inventory', 'Payments', 'Addresses', 'Profile']);
  });

  it('has the global loading bar, toasts and confirm sheet', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-top-progress')).not.toBeNull();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('app-toast-host')).not.toBeNull();
      expect(element.querySelector('app-confirm-host')).not.toBeNull();
    });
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
