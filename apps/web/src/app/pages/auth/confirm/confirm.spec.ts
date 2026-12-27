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
});
