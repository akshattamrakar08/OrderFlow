import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, OrderRow } from '@datastore';
import { CURRENCY_CODE, DatabaseError, OUTBOX_EVENT_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { currentTraceparent } from '@utility/telemetry';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { AddOrderItemRequestDto, AddOrderRequestDto } from './dto/add-order.request.dto';
import {
  OrderItemResponseDto,
  OrderPageResponseDto,
  OrderResponseDto,
  OrderSummaryResponseDto,
} from './dto/order.response.dto';
import { ORDER_LIST_LIMIT } from './enums/orders.enum';

interface PricedItem {
  productId: number;
  quantity: number;
  unitPrice: number;
}

@Injectable()
export class OrdersService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  /**
   * Saves the order, its items and the `ORDER_CREATED` event in one transaction and returns the
   * order id. Stock is not checked or reserved here: the inventory worker does that. Repeating a
   * request with the same key returns the order it already created.
   */
  async add(actorId: number, key: string, request: AddOrderRequestDto): Promise<number> {
    const requestHash = hashItems(request.items);
    const earlier = await this.findEarlier(actorId, key, requestHash);
    if (earlier) {
      return earlier.id;
    }

    const currency = await this.database.dao.currencies.getByCode(CURRENCY_CODE.INR);
    if (!currency?.isSupported) {
      throw new DomainError(
        ERROR_CODE.ORDER_CURRENCY_NOT_SUPPORTED,
        `Currency ${CURRENCY_CODE.INR} is not supported`,
      );
    }
    const items = await this.priceItems(request.items);
    const totalAmount = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const audit = { createdBy: actorId, updatedBy: actorId };
    const { orders, orderItems, outboxEvents } = this.database.dao;

    try {
      return await this.database.runInTransaction(async (transaction) => {
        const order = await orders.add(
          {
            userIdentityId: actorId,
            totalAmount,
            currencyId: currency.id,
            idempotencyKey: key,
            requestHash,
            ...audit,
          },
          transaction,
        );
        await orderItems.addAll(
          items.map((item) => ({ orderId: order.id, ...item, ...audit })),
          transaction,
        );
        await outboxEvents.add(
          {
            aggregateId: order.id,
            type: OUTBOX_EVENT_TYPE.ORDER_CREATED,
            // BIGINT values are strings in messages, as they are over HTTP.
            payload: {
              orderId: String(order.id),
              userIdentityId: String(actorId),
              totalAmount: String(totalAmount),
              items: items.map((item) => ({
                productId: String(item.productId),
                quantity: item.quantity,
                unitPrice: String(item.unitPrice),
              })),
            },
            traceContext: currentTraceparent(),
            ...audit,
          },
          transaction,
        );
        return order.id;
      });
    } catch (error) {
      // Another request with the same key committed first: answer with its order.
      if (error instanceof DatabaseError && error.code === ERROR_CODE.DATABASE_DUPLICATE_ENTRY) {
        const winner = await this.findEarlier(actorId, key, requestHash);
        if (winner) {
          return winner.id;
        }
      }
      throw error;
    }
  }

  async list(
    actorId: number,
    limit: number = ORDER_LIST_LIMIT.DEFAULT,
    offset = 0,
  ): Promise<OrderPageResponseDto> {
    const { orders } = this.database.dao;
    const [rows, total] = await Promise.all([
      orders.getByUser(actorId, limit, offset),
      orders.countByUser(actorId),
    ]);
    const items = rows.map(({ id, status, totalAmount, createdAt }) =>
      Object.assign(new OrderSummaryResponseDto(), { id, status, totalAmount, createdAt }),
    );
    return { items, total, limit, offset };
  }

  /** Another user's order is reported as missing, so ids reveal nothing. */
  async get(id: number, actorId: number): Promise<OrderResponseDto> {
    const order = await this.database.dao.orders.getById(id);
    if (!order || order.userIdentityId !== actorId) {
      throw new DomainError(ERROR_CODE.ORDER_NOT_FOUND, 'Order not found');
    }
    const items = await this.database.dao.orderItems.getByOrderId(id);
    const products = await this.database.dao.inventory.getByIds(
      items.map((item) => item.productId),
    );
    const names = new Map(products.map((product) => [product.id, product.name]));
    return Object.assign(new OrderResponseDto(), {
      id: order.id,
      status: order.status,
      totalAmount: order.totalAmount,
      items: items.map(({ productId, quantity, unitPrice }) =>
        Object.assign(new OrderItemResponseDto(), {
          productId,
          name: names.get(productId) ?? null,
          quantity,
          unitPrice,
        }),
      ),
      createdAt: order.createdAt,
    });
  }

  private async findEarlier(
    actorId: number,
    key: string,
    requestHash: string,
  ): Promise<OrderRow | undefined> {
    const order = await this.database.dao.orders.getByIdempotencyKey(actorId, key);
    if (order && order.requestHash !== requestHash) {
      throw new DomainError(ERROR_CODE.ORDER_IDEMPOTENCY_KEY_REUSED, 'Key used for another order');
    }
    return order;
  }

  /** Takes the price from inventory, never from the client. */
  private async priceItems(requested: AddOrderItemRequestDto[]): Promise<PricedItem[]> {
    const rows = await this.database.dao.inventory.getByIds(
      requested.map((item) => item.productId),
    );
    const products = new Map(rows.map((row) => [row.id, row]));
    return requested.map(({ productId, quantity }) => {
      const product = products.get(productId);
      if (!product) {
        throw new DomainError(ERROR_CODE.INVENTORY_NOT_FOUND, `Product ${productId} not found`);
      }
      if (product.unitPrice === null) {
        throw new DomainError(ERROR_CODE.INVENTORY_NOT_PRICED, `Product ${productId} has no price`);
      }
      return { productId, quantity, unitPrice: product.unitPrice };
    });
  }
}

/** The same items in any order give the same hash. */
function hashItems(items: AddOrderItemRequestDto[]): string {
  const canonical = items
    .map(({ productId, quantity }) => `${productId}:${quantity}`)
    .sort()
    .join(',');
  return createHash('sha256').update(canonical).digest('hex');
}
