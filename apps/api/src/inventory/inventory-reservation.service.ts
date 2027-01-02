import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, Transaction } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';

/**
 * Moves the stock of an order between available, held and sold. Each call runs inside the
 * caller's transaction, so a shortage on one item undoes the items already held: a reservation is
 * all or nothing. Items are taken in product order, so two orders for the same products cannot
 * wait on each other.
 */
@Injectable()
export class InventoryReservationService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  /** Holds every item; throws `INVENTORY_INSUFFICIENT_STOCK` if any has too few units available. */
  async reserve(orderId: number, actorId: number, transaction: Transaction): Promise<void> {
    const { inventory } = this.database.dao;
    for (const { productId, quantity } of await this.items(orderId, transaction)) {
      if (!(await inventory.reserveAvailable(productId, quantity, actorId, transaction))) {
        throw new DomainError(
          ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
          `Product ${productId} has fewer than ${quantity} units available`,
        );
      }
    }
  }

  /**
   * Holds every item if it can and says whether it did. Unlike `reserve` it leaves the caller's
   * transaction usable: on a shortage the items already held are given back first.
   */
  async tryReserve(orderId: number, actorId: number, transaction: Transaction): Promise<boolean> {
    const { inventory } = this.database.dao;
    const held: { productId: number; quantity: number }[] = [];
    for (const item of await this.items(orderId, transaction)) {
      if (
        !(await inventory.reserveAvailable(item.productId, item.quantity, actorId, transaction))
      ) {
        for (const { productId, quantity } of held) {
          await inventory.release(productId, quantity, actorId, transaction);
        }
        return false;
      }
      held.push(item);
    }
    return true;
  }

  /** Turns the held units into sold ones; throws `INVENTORY_NOT_RESERVED` if they are not held. */
  async commit(orderId: number, actorId: number, transaction: Transaction): Promise<void> {
    const { inventory } = this.database.dao;
    for (const { productId, quantity } of await this.items(orderId, transaction)) {
      if (!(await inventory.sell(productId, quantity, actorId, transaction))) {
        throw new DomainError(
          ERROR_CODE.INVENTORY_NOT_RESERVED,
          `Product ${productId} has fewer than ${quantity} units held`,
        );
      }
    }
  }

  /** Gives the held units back to the shelf; throws `INVENTORY_NOT_RESERVED` if they are not held. */
  async release(orderId: number, actorId: number, transaction: Transaction): Promise<void> {
    const { inventory } = this.database.dao;
    for (const { productId, quantity } of await this.items(orderId, transaction)) {
      if (!(await inventory.release(productId, quantity, actorId, transaction))) {
        throw new DomainError(
          ERROR_CODE.INVENTORY_NOT_RESERVED,
          `Product ${productId} has fewer than ${quantity} units held`,
        );
      }
    }
  }

  private async items(orderId: number, transaction: Transaction) {
    const items = await this.database.dao.orderItems.getByOrderId(orderId, transaction);
    return [...items].sort((a, b) => a.productId - b.productId);
  }
}
