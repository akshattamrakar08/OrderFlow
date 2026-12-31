import { inject, Injectable } from '@angular/core';
import { API_PATH } from '@core/constants/api.constant';
import { AddResult, StatusResult } from '@core/interfaces/api.interface';
import { ApiClient } from '@core/services/api-client';
import { Observable } from 'rxjs';
import { Address, AddressInput } from '../interfaces/address.interface';

@Injectable({ providedIn: 'root' })
export class AddressesApi {
  private readonly api = inject(ApiClient);

  list(): Observable<Address[]> {
    return this.api.get(API_PATH.ADDRESSES);
  }

  add(input: AddressInput): Observable<AddResult> {
    return this.api.add(API_PATH.ADDRESSES, input);
  }

  update(id: string, changes: Partial<AddressInput>): Observable<StatusResult> {
    return this.api.update(API_PATH.ADDRESSES, id, changes);
  }

  delete(id: string): Observable<StatusResult> {
    return this.api.remove(API_PATH.ADDRESSES, id);
  }
}
