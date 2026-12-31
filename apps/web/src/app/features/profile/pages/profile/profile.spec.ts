import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Confirm } from '@core/services/confirm';
import { Customer } from '@core/interfaces/account.interface';
import { Session } from '@core/services/session';
import { Toast } from '@core/services/toast';
import { Profile } from './profile';

const CUSTOMER: Customer = {
  id: '1',
  status: 'ACTIVE',
  email: 'ada@example.com',
  phoneNumber: null,
  fullName: 'Ada Lovelace',
  dateOfBirth: null,
  locale: 'en-US',
  currencyCode: null,
  timeZone: null,
  marketingOptIn: false,
  notifyByEmail: true,
  notifyBySms: false,
};

describe('Profile', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(Session).customer.set(CUSTOMER);
  });

  async function render() {
    const fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement };
  }

  it('shows who the customer is and their saved details', async () => {
    const { element } = await render();
    expect(element.querySelector('h1')?.textContent).toBe('Ada Lovelace');
    expect(element.querySelector('.avatar')?.textContent).toBe('A');
    expect((element.querySelector('#fullName') as HTMLInputElement).value).toBe('Ada Lovelace');
    expect((element.querySelector('#locale') as HTMLInputElement).value).toBe('en-US');
  });

  it('saves only the filled-in details, then reloads the customer', async () => {
    const toast = vi.spyOn(TestBed.inject(Toast), 'success');
    const { fixture, element } = await render();
    const name = element.querySelector('#fullName') as HTMLInputElement;
    name.value = 'Ada King';
    name.dispatchEvent(new Event('input'));
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const update = http.expectOne('/customers/me/update');
    expect(update.request.body).toEqual({
      fullName: 'Ada King',
      locale: 'en-US',
      notifyByEmail: true,
      notifyBySms: false,
      marketingOptIn: false,
    });
    update.flush({ status: true });
    http.expectOne('/customers/me').flush({ ...CUSTOMER, fullName: 'Ada King' });
    fixture.detectChanges();
    expect(toast).toHaveBeenCalledWith('Profile saved');
    expect(element.querySelector('h1')?.textContent).toBe('Ada King');
  });

  it('shows the server message when saving fails', async () => {
    const { fixture, element } = await render();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http
      .expectOne('/customers/me/update')
      .flush(
        { code: 1001, status: 400, message: 'Validation failed' },
        { status: 400, statusText: 'Bad Request' },
      );
    fixture.detectChanges();
    expect(element.querySelector('.alert')?.textContent).toContain('Validation failed');
  });

  it('signs out', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { element } = await render();
    const buttons = element.querySelectorAll<HTMLButtonElement>('.account button');
    buttons[0].click();
    http.expectOne('/auth/logout').flush(null);
    await vi.waitFor(() => expect(navigate).toHaveBeenCalledWith(['/login']));
    expect(TestBed.inject(Session).signedIn()).toBe(false);
  });

  it('deletes the account only after it is confirmed', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const confirm = TestBed.inject(Confirm);
    const { element } = await render();
    const remove = element.querySelectorAll<HTMLButtonElement>('.account button')[1];

    remove.click();
    confirm.answer(false);
    await Promise.resolve();
    http.expectNone('/customers/me/delete');

    remove.click();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(true);
    const request = await vi.waitFor(() => http.expectOne('/customers/me/delete'));
    request.flush({ status: true });
    expect(navigate).toHaveBeenCalledWith(['/login']);
    expect(TestBed.inject(Session).signedIn()).toBe(false);
  });
});
