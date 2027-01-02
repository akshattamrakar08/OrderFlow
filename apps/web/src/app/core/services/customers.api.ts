import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_PATH } from '../constants/api.constant';
import {
  ConfirmRequest,
  Customer,
  CustomerChanges,
  RegisterRequest,
  ResendConfirmationRequest,
} from '../interfaces/account.interface';
import { AddResult, StatusResult } from '../interfaces/api.interface';
import { ApiClient } from './api-client';

const ME = `${API_PATH.CUSTOMERS}/me`;

@Injectable({ providedIn: 'root' })
export class CustomersApi {
  private readonly api = inject(ApiClient);

  register(request: RegisterRequest): Observable<AddResult> {
    return this.api.add(`${API_PATH.CUSTOMERS}/register`, request);
  }

  confirm(request: ConfirmRequest): Observable<void> {
    return this.api.post(`${API_PATH.CUSTOMERS}/confirm`, request);
  }

  resendConfirmation(request: ResendConfirmationRequest): Observable<void> {
    return this.api.post(`${API_PATH.CUSTOMERS}/resend-confirmation`, request);
  }

  get(): Observable<Customer> {
    return this.api.get(ME);
  }

  update(changes: CustomerChanges): Observable<StatusResult> {
    return this.api.post(`${ME}/update`, changes);
  }

  delete(): Observable<StatusResult> {
    return this.api.post(`${ME}/delete`);
  }
}
