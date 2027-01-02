import type { AddressRow, Changes, NewAddressRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface AddressesDao {
  add(row: NewAddressRow, transaction?: Transaction): Promise<AddressRow>;
  getById(id: number, transaction?: Transaction): Promise<AddressRow | undefined>;
  getByIds(ids: number[], transaction?: Transaction): Promise<AddressRow[]>;
  update(
    id: number,
    changes: Changes<NewAddressRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<AddressRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
