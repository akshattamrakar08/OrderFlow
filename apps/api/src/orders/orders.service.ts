import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { CurrencyRow, DatabaseConnection, OrderRow } from '@datastore';
import { DatabaseError, OUTBOX_EVENT_TYPE, RESOURCE_TYPE } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { currentTraceparent } from '@utility/telemetry';
import { currencyCodes } from '../common/currency-codes';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { AddOrderItemRequestDto, AddOrderRequestDto } from './dto/add-order.request.dto';
import {
  OrderItemResponseDto,
  OrderPageResponseDto,
  OrderResponseDto,
  OrderSummaryResponseDto,
} from './dto/order.response.dto';
import { ORDER_LIST_LIMIT } from './enums/orders.enum';
import type { PricedItem } from './interfaces/order.interface';

@Injectable()
export class OrdersService {
  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  /**
   * Saves the order, its items and the `ORDER_CREATED` event in one transaction and returns the
   * order id. Stock is checked so an order that cannot be filled is refused early, but it is not
   * reserved: units are held when payment starts, under the inventory version lock. Repeating a
   * request with the same key returns the order it already created.
   */
  async add(actorId: number, key: string, request: AddOrderRequestDto): Promise<number> {
    const requestHash = hashItems(request.items);
    const earlier = await this.findEarlier(actorId, key, requestHash);
    if (earlier) {
      return earlier.id;
    }

    const items = await this.priceItems(request.items);
    const currency = await this.supportedCurrency(items);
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
          items.map(({ productId, quantity, unitPrice }) => ({
            orderId: order.id,
            productId,
            quantity,
            unitPrice,
            ...audit,
          })),
          transaction,
        );
        await outboxEvents.add(
          {
            resourceType: RESOURCE_TYPE.ORDER,
            resourceId: order.id,
            type: OUTBOX_EVENT_TYPE.ORDER_CREATED,
            // BIGINT values are strings in messages, as they are over HTTP.
            payload: {
              orderId: String(order.id),
              userIdentityId: String(actorId),
              totalAmount: String(totalAmount),
              currency: currency.code,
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
    const codes = await currencyCodes(
      this.database.dao.currencies,
      rows.map((row) => row.currencyId),
    );
    const items = rows.map(({ id, status, totalAmount, currencyId, createdAt }) =>
      Object.assign(new OrderSummaryResponseDto(), {
        id,
        status,
        totalAmount,
        currency: codes.get(currencyId),
        createdAt,
      }),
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
    const codes = await currencyCodes(this.database.dao.currencies, [order.currencyId]);
    return Object.assign(new OrderResponseDto(), {
      id: order.id,
      status: order.status,
      totalAmount: order.totalAmount,
      currency: codes.get(order.currencyId),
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

  /** One currency for the whole order, and one the system supports. */
  private async supportedCurrency(items: PricedItem[]): Promise<CurrencyRow> {
    const [{ currencyId }] = items;
    if (items.some((item) => item.currencyId !== currencyId)) {
      throw new DomainError(ERROR_CODE.ORDER_MIXED_CURRENCIES, 'Items use different currencies');
    }
    const row = await this.database.dao.currencies.getById(currencyId);
    if (!row?.isSupported) {
      throw new DomainError(
        ERROR_CODE.ORDER_CURRENCY_NOT_SUPPORTED,
        `Currency ${row?.code ?? currencyId} is not supported`,
      );
    }
    return row;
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
      if (product.available < quantity) {
        throw new DomainError(
          ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK,
          `Product ${productId} has ${product.available} available, ${quantity} requested`,
        );
      }
      return {
        productId,
        quantity,
        unitPrice: product.unitPrice,
        currencyId: product.currencyId,
      };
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
