import type { ORDER_STATUS } from '../../enums/database.enum';
import type { NewOrderRow, OrderRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface OrdersDao {
  add(row: NewOrderRow, transaction?: Transaction): Promise<OrderRow>;
  getById(id: number, transaction?: Transaction): Promise<OrderRow | undefined>;
  /** One user's live orders, newest first. */
  getByUser(
    userIdentityId: number,
    limit: number,
    offset: number,
    transaction?: Transaction,
  ): Promise<OrderRow[]>;
  countByUser(userIdentityId: number, transaction?: Transaction): Promise<number>;
  /** Includes soft-deleted orders: a key is never used twice by one user. */
  getByIdempotencyKey(
    userIdentityId: number,
    idempotencyKey: string,
    transaction?: Transaction,
  ): Promise<OrderRow | undefined>;
  /** Moves the order only if it is still in one of the `from` states; false if it was not. */
  transition(
    id: number,
    from: ORDER_STATUS[],
    to: ORDER_STATUS,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
}
