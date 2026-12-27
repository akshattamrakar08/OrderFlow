import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { LoginRequest } from './models';

@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(request: LoginRequest): Observable<{ expiresInSeconds: number }> {
    return this.http.post<{ expiresInSeconds: number }>('/auth/login', request);
  }

  refresh(): Observable<{ expiresInSeconds: number }> {
    return this.http.post<{ expiresInSeconds: number }>('/auth/refresh', {});
  }

  logout(): Observable<void> {
    return this.http.post<void>('/auth/logout', {});
  }
}
