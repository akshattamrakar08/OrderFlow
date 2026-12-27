import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AddResult,
  ConfirmRequest,
  Customer,
  CustomerChanges,
  RegisterRequest,
  StatusResult,
} from './models';

@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly http = inject(HttpClient);

  register(request: RegisterRequest): Observable<AddResult> {
    return this.http.post<AddResult>('/customers/register', request);
  }

  confirm(request: ConfirmRequest): Observable<void> {
    return this.http.post<void>('/customers/confirm', request);
  }

  get(): Observable<Customer> {
    return this.http.get<Customer>('/customers/me');
  }

  update(changes: CustomerChanges): Observable<StatusResult> {
    return this.http.post<StatusResult>('/customers/me/update', changes);
  }

  delete(): Observable<StatusResult> {
    return this.http.post<StatusResult>('/customers/me/delete', {});
  }
}
