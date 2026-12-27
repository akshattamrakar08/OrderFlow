import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AddInventoryInput,
  AddResult,
  InventoryItem,
  InventoryPage,
  StatusResult,
  UpdateInventoryInput,
} from './models';

const BASE = '/inventory';

@Injectable({ providedIn: 'root' })
export class InventoryApi {
  private readonly http = inject(HttpClient);

  list(limit: number, offset: number): Observable<InventoryPage> {
    const params = new HttpParams().set('limit', limit).set('offset', offset);
    return this.http.get<InventoryPage>(BASE, { params });
  }

  get(id: string): Observable<InventoryItem> {
    return this.http.get<InventoryItem>(`${BASE}/${id}`);
  }

  add(input: AddInventoryInput): Observable<AddResult> {
    return this.http.post<AddResult>(BASE, input);
  }

  update(id: string, changes: UpdateInventoryInput): Observable<StatusResult> {
    return this.http.post<StatusResult>(`${BASE}/update/${id}`, changes);
  }

  delete(id: string): Observable<StatusResult> {
    return this.http.post<StatusResult>(`${BASE}/delete/${id}`, {});
  }
}
