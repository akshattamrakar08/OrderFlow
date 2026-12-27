import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AddResult, Address, AddressInput, StatusResult } from './models';

const BASE = '/customers/me/addresses';

@Injectable({ providedIn: 'root' })
export class AddressesApi {
  private readonly http = inject(HttpClient);

  list(): Observable<Address[]> {
    return this.http.get<Address[]>(BASE);
  }

  add(input: AddressInput): Observable<AddResult> {
    return this.http.post<AddResult>(BASE, input);
  }

  update(id: string, changes: Partial<AddressInput>): Observable<StatusResult> {
    return this.http.post<StatusResult>(`${BASE}/update/${id}`, changes);
  }

  delete(id: string): Observable<StatusResult> {
    return this.http.post<StatusResult>(`${BASE}/delete/${id}`, {});
  }
}
