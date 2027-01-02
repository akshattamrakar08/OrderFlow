import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Confirm } from './confirm';

describe('Confirm page', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(identifier = '') {
    const fixture = TestBed.createComponent(Confirm);
    fixture.componentRef.setInput('identifier', identifier);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    return { fixture, element };
  }

  it('fills in who is confirming from the link', async () => {
    const { fixture, element } = render('ada@example.com');
    await fixture.whenStable();
    expect((element.querySelector('#identifier') as HTMLInputElement).value).toBe(
      'ada@example.com',
    );
  });

  it('sends the code and goes to the login page', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, element } = render('ada@example.com');
    await fixture.whenStable();
    const code = element.querySelector('#code') as HTMLInputElement;
    code.value = '123456';
    code.dispatchEvent(new Event('input'));
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const request = http.expectOne('/customers/confirm');
    expect(request.request.body).toEqual({ identifier: 'ada@example.com', code: '123456' });
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('does not send without a code', async () => {
    const { fixture, element } = render('ada@example.com');
    await fixture.whenStable();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectNone('/customers/confirm');
  });

  describe('sending a new code', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    const resendButton = (element: HTMLElement) =>
      element.querySelector('button.link') as HTMLButtonElement | null;

    it('makes the person wait a minute, counting down, before asking again', () => {
      const { fixture, element } = render('ada@example.com');
      expect(element.textContent).toContain('Send a new code in 60s');
      expect(resendButton(element)).toBeNull();
      vi.advanceTimersByTime(10_000);
      fixture.detectChanges();
      expect(element.textContent).toContain('Send a new code in 50s');
      vi.advanceTimersByTime(50_000);
      fixture.detectChanges();
      expect(resendButton(element)).not.toBeNull();
    });

    it('asks for a new code and waits a minute again', () => {
      const { fixture, element } = render('ada@example.com');
      vi.advanceTimersByTime(60_000);
      fixture.detectChanges();
      resendButton(element)?.click();
      const request = http.expectOne('/customers/resend-confirmation');
      expect(request.request.body).toEqual({ identifier: 'ada@example.com' });
      request.flush(null, { status: 204, statusText: 'No Content' });
      fixture.detectChanges();
      expect(element.textContent).toContain('Send a new code in 60s');
    });

    it('shows why a new code was refused and lets the person try again', () => {
      const { fixture, element } = render('ada@example.com');
      vi.advanceTimersByTime(60_000);
      fixture.detectChanges();
      resendButton(element)?.click();
      http
        .expectOne('/customers/resend-confirmation')
        .flush(
          { code: 3012, status: 429, message: 'Too many codes were requested.' },
          { status: 429, statusText: 'Too Many Requests' },
        );
      fixture.detectChanges();
      expect(element.querySelector('.alert')?.textContent).toContain('Too many codes');
      expect(resendButton(element)).not.toBeNull();
    });
  });

  it('shows the message when the code is wrong and stays on the page', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, element } = render('ada@example.com');
    await fixture.whenStable();
    const code = element.querySelector('#code') as HTMLInputElement;
    code.value = '000000';
    code.dispatchEvent(new Event('input'));
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http
      .expectOne('/customers/confirm')
      .flush(
        { code: 3007, status: 400, message: 'The confirmation code is not correct.' },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('not correct');
    expect(navigate).not.toHaveBeenCalled();
  });
});
