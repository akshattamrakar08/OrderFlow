import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Session } from '@core/services/session';
import { Theme } from '@core/services/theme';
import { Shell } from './shell';

describe('Shell', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'login', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
  });

  function render() {
    const fixture = TestBed.createComponent(Shell);
    TestBed.inject(Session).customer.set({ fullName: 'Ada Lovelace' } as never);
    fixture.detectChanges();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('lists every area in the sidebar and five tabs on phones', () => {
    const { element } = render();
    const sidebar = Array.from(element.querySelectorAll('.sidebar .link'), (a) =>
      a.textContent?.trim(),
    );
    expect(sidebar).toEqual([
      'Overview',
      'Orders',
      'Inventory',
      'Payments',
      'Addresses',
      'Profile',
    ]);
    const tabs = Array.from(element.querySelectorAll('.tabbar .name'), (a) =>
      a.textContent?.trim(),
    );
    expect(tabs).toEqual(['Home', 'Orders', 'Stock', 'Pay', 'Me']);
  });

  it('shows who is signed in', () => {
    expect(render().element.querySelector('.who')?.textContent).toBe('Ada Lovelace');
  });

  it('switches between light and dark', () => {
    const { fixture, element } = render();
    const theme = TestBed.inject(Theme);
    const before = theme.dark();
    (element.querySelector('.topbar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(theme.dark()).toBe(!before);
    theme.toggle();
  });

  it('signs out and goes to the login page', async () => {
    const { element } = render();
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigate');
    (element.querySelector('[aria-label="Sign out"]') as HTMLButtonElement).click();
    TestBed.inject(HttpTestingController).expectOne('/auth/logout').flush(null);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/login']));
    expect(TestBed.inject(Session).signedIn()).toBe(false);
  });
});
