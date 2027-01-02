import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Login } from './login';

describe('Login', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(returnUrl?: string) {
    const fixture = TestBed.createComponent(Login);
    if (returnUrl) fixture.componentRef.setInput('returnUrl', returnUrl);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const fill = (selector: string, value: string) => {
      const input = element.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    const submit = () => {
      (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
      fixture.detectChanges();
    };
    return { fixture, element, fill, submit };
  }

  it('does not call the API with an empty form', () => {
    const { submit } = render();
    submit();
    http.expectNone('/auth/login');
  });

  it('signs in, loads the customer and goes to the page that was asked for', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const { fill, submit } = render('/addresses');
    fill('#identifier', 'ada@example.com');
    fill('#password', 'Correct-horse-9');
    submit();

    http.expectOne('/auth/login').flush({ expiresInSeconds: 3600 });
    http.expectOne('/customers/me').flush({ id: '1', fullName: 'Ada' });
    expect(navigate).toHaveBeenCalledWith('/addresses');
  });

  it('never follows a return address that leaves the app', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const { fill, submit } = render('//evil.example');
    fill('#identifier', 'ada@example.com');
    fill('#password', 'Correct-horse-9');
    submit();
    http.expectOne('/auth/login').flush({ expiresInSeconds: 3600 });
    http.expectOne('/customers/me').flush({ id: '1' });
    expect(navigate).toHaveBeenCalledWith('/');
  });

  it('takes a user who has not confirmed yet to the code page', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fill, submit } = render();
    fill('#identifier', ' ada@example.com ');
    fill('#password', 'Correct-horse-9');
    submit();
    http
      .expectOne('/auth/login')
      .flush(
        { code: 3005, status: 403, message: 'Please confirm your account before signing in.' },
        { status: 403, statusText: 'Forbidden' },
      );
    expect(navigate).toHaveBeenCalledWith(['/confirm'], {
      queryParams: { identifier: 'ada@example.com' },
    });
  });

  it('shows the server message when sign-in fails', () => {
    const { fixture, element, fill, submit } = render();
    fill('#identifier', 'ada@example.com');
    fill('#password', 'wrong');
    submit();
    http
      .expectOne('/auth/login')
      .flush(
        { code: 3001, status: 401, message: 'Email or password is incorrect.' },
        { status: 401, statusText: 'Unauthorized' },
      );
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('incorrect');
  });
});
