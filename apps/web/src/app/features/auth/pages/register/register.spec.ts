import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Register } from './register';

describe('Register', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render() {
    const fixture = TestBed.createComponent(Register);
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

  it('does not send an incomplete form', () => {
    const { submit } = render();
    submit();
    http.expectNone('/customers/register');
  });

  it('needs an email, even with a phone number', () => {
    const { fill, submit } = render();
    fill('#fullName', 'Ada Lovelace');
    fill('#phoneNumber', '+14155550123');
    fill('#password', 'Correct-horse-9');
    submit();
    http.expectNone('/customers/register');
  });

  it('sends the optional phone number along with the email', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fill, submit } = render();
    fill('#fullName', 'Ada Lovelace');
    fill('#email', 'ada@example.com');
    fill('#phoneNumber', '+14155550123');
    fill('#password', 'Correct-horse-9');
    submit();
    expect(http.expectOne('/customers/register').request.body).toMatchObject({
      email: 'ada@example.com',
      phoneNumber: '+14155550123',
    });
  });

  it('registers with the email, then asks for the code', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fill, submit } = render();
    fill('#fullName', 'Ada Lovelace');
    fill('#email', 'ada@example.com');
    fill('#password', 'Correct-horse-9');
    submit();

    const request = http.expectOne('/customers/register');
    expect(request.request.body).toEqual({
      fullName: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'Correct-horse-9',
    });
    request.flush({ id: '1', status: true });
    expect(navigate).toHaveBeenCalledWith(['/confirm'], {
      queryParams: { identifier: 'ada@example.com' },
    });
  });

  it('shows the server message when the email is taken', () => {
    const { fixture, element, fill, submit } = render();
    fill('#fullName', 'Ada');
    fill('#email', 'ada@example.com');
    fill('#password', 'Correct-horse-9');
    submit();
    http
      .expectOne('/customers/register')
      .flush(
        { code: 9001, status: 409, message: 'That email is already registered.' },
        { status: 409, statusText: 'Conflict' },
      );
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('already registered');
  });
});
