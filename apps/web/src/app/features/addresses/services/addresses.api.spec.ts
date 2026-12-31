import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ADDRESS_TYPE } from '../enums/address.enum';
import { AddressesApi } from './addresses.api';

describe('AddressesApi', () => {
  let api: AddressesApi;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(AddressesApi);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists with GET', () => {
    api.list().subscribe();
    expect(http.expectOne('/customers/me/addresses').request.method).toBe('GET');
  });

  it('adds with POST', () => {
    api
      .add({
        recipientName: 'Ada',
        line1: '1 Market Street',
        city: 'San Francisco',
        countryCode: 'US',
        addressType: ADDRESS_TYPE.SHIPPING,
      })
      .subscribe();
    expect(http.expectOne('/customers/me/addresses').request.method).toBe('POST');
  });

  it('updates and deletes with POST to the action paths', () => {
    api.update('7', { city: 'Oakland' }).subscribe();
    api.delete('7').subscribe();
    expect(http.expectOne('/customers/me/addresses/update/7').request.method).toBe('POST');
    expect(http.expectOne('/customers/me/addresses/delete/7').request.method).toBe('POST');
  });
});
