import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AddResult, StatusResult } from '../interfaces/api.interface';

/**
 * The one place that knows the API's call shapes: a page is `?limit&offset`, an add answers
 * `{ id, status }`, update and delete are POSTs that answer `{ status }`. Feature services say
 * what to call and with what; the base address and headers come from the interceptors.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  get<T>(path: string): Observable<T> {
    return this.http.get<T>(path);
  }

  page<T>(path: string, limit: number, offset: number): Observable<T> {
    const params = new HttpParams().set('limit', limit).set('offset', offset);
    return this.http.get<T>(path, { params });
  }

  post<T>(path: string, body: unknown = {}, headers?: Record<string, string>): Observable<T> {
    return this.http.post<T>(path, body, { headers });
  }

  add(path: string, input: unknown, headers?: Record<string, string>): Observable<AddResult> {
    return this.post<AddResult>(path, input, headers);
  }

  update(path: string, id: string, changes: unknown): Observable<StatusResult> {
    return this.post<StatusResult>(`${path}/update/${id}`, changes);
  }

  remove(path: string, id: string): Observable<StatusResult> {
    return this.post<StatusResult>(`${path}/delete/${id}`);
  }
}
