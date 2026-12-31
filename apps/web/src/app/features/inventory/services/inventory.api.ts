import { inject, Injectable } from '@angular/core';
import { API_PATH } from '@core/constants/api.constant';
import { AddResult, StatusResult } from '@core/interfaces/api.interface';
import { ApiClient } from '@core/services/api-client';
import { Observable } from 'rxjs';
import {
  AddInventoryInput,
  InventoryItem,
  InventoryPage,
  UpdateInventoryInput,
} from '../interfaces/inventory.interface';

@Injectable({ providedIn: 'root' })
export class InventoryApi {
  private readonly api = inject(ApiClient);

  list(limit: number, offset: number): Observable<InventoryPage> {
    return this.api.page(API_PATH.INVENTORY, limit, offset);
  }

  get(id: string): Observable<InventoryItem> {
    return this.api.get(`${API_PATH.INVENTORY}/${id}`);
  }

  add(input: AddInventoryInput): Observable<AddResult> {
    return this.api.add(API_PATH.INVENTORY, input);
  }

  update(id: string, changes: UpdateInventoryInput): Observable<StatusResult> {
    return this.api.update(API_PATH.INVENTORY, id, changes);
  }

  delete(id: string): Observable<StatusResult> {
    return this.api.remove(API_PATH.INVENTORY, id);
  }
}
