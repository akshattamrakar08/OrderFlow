import type { Changes, CustomerRow, NewCustomerRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface CustomersDao {
  add(row: NewCustomerRow, transaction?: Transaction): Promise<CustomerRow>;
  getById(id: number, transaction?: Transaction): Promise<CustomerRow | undefined>;
  update(
    id: number,
    changes: Changes<NewCustomerRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<CustomerRow | undefined>;
  delete(id: number, actorId: number, transaction?: Transaction): Promise<boolean>;
}
