import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { API_URL } from '../constants/api.constant';
import { apiInterceptor } from './api.interceptor';

describe('apiInterceptor', () => {
  function setup(base?: string) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiInterceptor])),
        provideHttpClientTesting(),
        ...(base === undefined ? [] : [{ provide: API_URL, useValue: base }]),
      ],
    });
    return { http: TestBed.inject(HttpClient), controller: TestBed.inject(HttpTestingController) };
  }

  it('asks for JSON and leaves the address alone by default', () => {
    const { http, controller } = setup();
    http.get('/orders').subscribe();
    const request = controller.expectOne('/orders');
    expect(request.request.headers.get('Accept')).toBe('application/json');
  });

  it('puts the configured API address in front of paths', () => {
    const { http, controller } = setup('https://api.example.test');
    http.get('/orders').subscribe();
    controller.expectOne('https://api.example.test/orders');
  });
});
