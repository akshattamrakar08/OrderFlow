import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { API_PATH } from '../constants/api.constant';
import { LoginRequest } from '../interfaces/account.interface';
import { SessionExpiry as SessionExpiry } from '../interfaces/api.interface';
import { ApiClient } from './api-client';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly api = inject(ApiClient);

  login(request: LoginRequest): Observable<SessionExpiry> {
    return this.api.post(`${API_PATH.AUTH}/login`, request);
  }

  refresh(): Observable<SessionExpiry> {
    return this.api.post(`${API_PATH.AUTH}/refresh`);
  }

  logout(): Observable<void> {
    return this.api.post(`${API_PATH.AUTH}/logout`);
  }
}
