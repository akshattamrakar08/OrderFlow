import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ADDRESS_TYPE } from '../../enums/address.enum';
import { Address } from '../../interfaces/address.interface';
import { Confirm } from '@core/services/confirm';
import { Toast } from '@core/services/toast';
import { Addresses } from './addresses';

const HOME: Address = {
  id: '10',
  recipientName: 'Ada Lovelace',
  phoneNumber: null,
  line1: '1 Market Street',
  line2: null,
  city: 'San Francisco',
  stateRegion: 'CA',
  postalCode: '94105',
  countryCode: 'US',
  addressType: ADDRESS_TYPE.SHIPPING,
  isDefault: true,
};
const WORK: Address = { ...HOME, id: '11', line1: '2 Main Street', isDefault: false };

describe('Addresses', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function render(addresses: Address[] | null = [HOME, WORK]) {
    const fixture = TestBed.createComponent(Addresses);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    if (addresses) {
      http.expectOne('/customers/me/addresses').flush(addresses);
      fixture.detectChanges();
    }
    return { fixture, element };
  }

  const fill = (element: HTMLElement, selector: string, value: string) => {
    const input = element.querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    input.value = value;
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input'));
  };

  it('shows placeholders while loading', () => {
    const { element } = render(null);
    expect(element.querySelectorAll('app-skeleton')).toHaveLength(3);
    http.expectOne('/customers/me/addresses').flush([]);
  });

  it('shows an empty state with a way to add the first address', () => {
    const { element } = render([]);
    expect(element.textContent).toContain('No saved addresses yet');
    expect(element.querySelector('.empty button')).not.toBeNull();
  });

  it('lists the addresses with their type, default and country name', () => {
    const { element } = render();
    const rows = element.querySelectorAll('.row');
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('1 Market Street');
    expect(rows[0].textContent).toContain('Default');
    expect(rows[0].textContent).toContain('United States');
    expect(rows[1].textContent).not.toContain('Default');
  });

  it('offers "make default" only on addresses that are not the default', () => {
    const { element } = render();
    const items = element.querySelectorAll('.swipe-item');
    expect(items[0].querySelector('[aria-label="Make default"]')).toBeNull();
    expect(items[1].querySelector('[aria-label="Make default"]')).not.toBeNull();
  });

  it('shows a retry when the list cannot be loaded', () => {
    const { fixture, element } = render(null);
    http
      .expectOne('/customers/me/addresses')
      .flush(null, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(element.querySelector('.retry')).not.toBeNull();
    (element.querySelector('.retry button') as HTMLButtonElement).click();
    http.expectOne('/customers/me/addresses').flush([]);
  });

  it('adds an address from the sheet, leaving the default for the server to choose', () => {
    const toast = vi.spyOn(TestBed.inject(Toast), 'success');
    const { fixture, element } = render([]);
    (element.querySelector('.fab') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();

    fill(element, '#recipientName', 'Ada Lovelace');
    fill(element, '#line1', '1 Market Street');
    fill(element, '#city', 'San Francisco');
    fill(element, '#countryCode', 'US');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));

    const request = http.expectOne('/customers/me/addresses');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      addressType: 'SHIPPING',
      recipientName: 'Ada Lovelace',
      line1: '1 Market Street',
      city: 'San Francisco',
      countryCode: 'US',
    });
    request.flush({ id: '10', status: true });
    http.expectOne('/customers/me/addresses').flush([HOME]);
    expect(toast).toHaveBeenCalledWith('Address added');
  });

  it('does not send an incomplete address', () => {
    const { fixture, element } = render([]);
    (element.querySelector('.fab') as HTMLButtonElement).click();
    fixture.detectChanges();
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectNone('/customers/me/addresses/update/10');
    http.expectNone({ method: 'POST', url: '/customers/me/addresses' });
  });

  it('edits through the update route', () => {
    const { fixture, element } = render();
    (element.querySelectorAll('.row')[0] as HTMLElement).click();
    fixture.detectChanges();
    expect((element.querySelector('#city') as HTMLInputElement).value).toBe('San Francisco');

    fill(element, '#city', 'Oakland');
    (element.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const request = http.expectOne('/customers/me/addresses/update/10');
    expect(request.request.body).toMatchObject({ city: 'Oakland', isDefault: true });
    request.flush({ status: true });
    http.expectOne('/customers/me/addresses').flush([HOME]);
  });

  it('makes an address the default', () => {
    const { element } = render();
    (element.querySelector('[aria-label="Make default"]') as HTMLButtonElement).click();
    const request = http.expectOne('/customers/me/addresses/update/11');
    expect(request.request.body).toEqual({ isDefault: true });
    request.flush({ status: true });
    http.expectOne('/customers/me/addresses').flush([HOME, WORK]);
  });

  it('deletes only after the customer confirms', async () => {
    const confirm = TestBed.inject(Confirm);
    const { fixture, element } = render();
    const remove = () =>
      (element.querySelectorAll('[aria-label="Delete address"]')[1] as HTMLButtonElement).click();

    remove();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(false);
    await Promise.resolve();
    http.expectNone('/customers/me/addresses/delete/11');

    remove();
    await vi.waitFor(() => expect(confirm.visible()).toBe(true));
    confirm.answer(true);
    const request = await vi.waitFor(() => http.expectOne('/customers/me/addresses/delete/11'));
    request.flush({ status: true });
    fixture.detectChanges();
    expect(element.querySelectorAll('.row')).toHaveLength(1);
    http.expectOne('/customers/me/addresses').flush([HOME]);
  });

  it('reloads when pulled down', () => {
    const { element } = render();
    const refresh = element.querySelector('app-pull-to-refresh') as HTMLElement;
    const touch = (type: string, y: number) =>
      Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
        touches: [{ clientY: y }],
      });
    refresh.dispatchEvent(touch('touchstart', 100));
    refresh.dispatchEvent(touch('touchmove', 300));
    refresh.dispatchEvent(new Event('touchend'));
    http.expectOne('/customers/me/addresses').flush([HOME]);
  });
});
