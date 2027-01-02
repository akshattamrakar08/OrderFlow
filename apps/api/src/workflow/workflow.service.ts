import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection, OrderRow, WorkflowRow } from '@datastore';
import {
  DatabaseError,
  ORDER_CANCEL_REASON,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  WORKFLOW_RESOURCE_TYPE,
  WORKFLOW_TYPE,
} from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { addOrderEvent } from '../common/order-event';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { OrderUpdatesFeed } from '../realtime/order-updates.feed';
import { InventoryReservationService } from '../inventory/inventory-reservation.service';
import { MILLIS, ORDER_PAYMENT_STATE, STOCK_STATUS, WORKFLOW_CONTEXT } from './enums/workflow.enum';

const HOLDING: readonly string[] = [
  ORDER_PAYMENT_STATE.RESERVED,
  ORDER_PAYMENT_STATE.CONFIRMING,
  ORDER_PAYMENT_STATE.CONFIRMED,
];

/**
 * Starts the payment of an order. The customer's final Pay button comes here first: the stock is
 * held now, and only if that works does the browser go on to the payment provider. If the stock is
 * gone the order is cancelled on the spot and nothing is charged.
 */
@Injectable()
export class WorkflowService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly reservations: InventoryReservationService,
    private readonly updates: OrderUpdatesFeed,
  ) {}

  /** Holds the stock of the order. Repeating it while the hold stands changes nothing. */
  async attemptPayment(actorId: number, orderId: number): Promise<void> {
    const order = await this.ownedOrder(actorId, orderId);
    const workflow = await this.getOrStart(order, actorId);
    if (HOLDING.includes(workflow.state)) {
      return;
    }
    if (workflow.state !== ORDER_PAYMENT_STATE.READY.valueOf()) {
      throw this.notPayable();
    }
    try {
      await this.reserve(workflow, actorId);
    } catch (error) {
      if (error instanceof DomainError && error.code === ERROR_CODE.INVENTORY_INSUFFICIENT_STOCK) {
        await this.soldOut(workflow, actorId);
      }
      throw error;
    }
  }

  private async reserve(workflow: WorkflowRow, actorId: number): Promise<void> {
    const holdEnds = new Date(
      Date.now() + this.config.workflow.stockHoldSeconds * MILLIS.PER_SECOND,
    );
    await this.database.runInTransaction(async (transaction) => {
      await this.reservations.reserve(workflow.resourceId, actorId, transaction);
      const moved = await this.database.dao.workflows.update(
        workflow.id,
        {
          from: [ORDER_PAYMENT_STATE.READY],
          to: ORDER_PAYMENT_STATE.RESERVED,
          context: {
            [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.RESERVED,
            [WORKFLOW_CONTEXT.RESERVED_AT]: new Date().toISOString(),
            [WORKFLOW_CONTEXT.HOLD_EXPIRES_AT]: holdEnds.toISOString(),
          },
        },
        actorId,
        transaction,
      );
      if (!moved) {
        throw this.notPayable();
      }
      await addOrderEvent(
        this.database.dao,
        { type: OUTBOX_EVENT_TYPE.INVENTORY_RESERVED, orderId: workflow.resourceId, actorId },
        transaction,
      );
      await addOrderEvent(
        this.database.dao,
        {
          type: OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK,
          orderId: workflow.resourceId,
          actorId,
          extra: { dueAt: holdEnds.toISOString() },
        },
        transaction,
      );
    });
  }

  private async soldOut(workflow: WorkflowRow, actorId: number): Promise<void> {
    const orderId = workflow.resourceId;
    await this.database.runInTransaction(async (transaction) => {
      const moved = await this.database.dao.workflows.update(
        workflow.id,
        {
          from: [ORDER_PAYMENT_STATE.READY],
          to: ORDER_PAYMENT_STATE.CANCELLED,
          completed: true,
          context: {
            [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.UNAVAILABLE,
            [WORKFLOW_CONTEXT.CANCEL_REASON]: ORDER_CANCEL_REASON.OUT_OF_STOCK,
          },
        },
        actorId,
        transaction,
      );
      if (!moved) {
        return;
      }
      await this.database.dao.orders.transition(
        orderId,
        [ORDER_STATUS.PENDING],
        ORDER_STATUS.CANCELLED,
        actorId,
        transaction,
      );
      const { dao } = this.database;
      await addOrderEvent(
        dao,
        { type: OUTBOX_EVENT_TYPE.INVENTORY_RESERVATION_FAILED, orderId, actorId },
        transaction,
      );
      await addOrderEvent(
        dao,
        { type: OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED, orderId, actorId },
        transaction,
      );
      await addOrderEvent(
        dao,
        {
          type: OUTBOX_EVENT_TYPE.ORDER_CANCELLED,
          orderId,
          actorId,
          extra: { reason: ORDER_CANCEL_REASON.OUT_OF_STOCK },
        },
        transaction,
      );
    });
    this.updates.publish(orderId);
  }

  private async getOrStart(order: OrderRow, actorId: number): Promise<WorkflowRow> {
    const { workflows } = this.database.dao;
    const find = () =>
      workflows.getByResource(WORKFLOW_TYPE.ORDER_PAYMENT, WORKFLOW_RESOURCE_TYPE.ORDER, order.id);
    const existing = await find();
    if (existing) {
      return existing;
    }
    if (order.status !== ORDER_STATUS.PENDING) {
      throw this.notPayable();
    }
    try {
      return await workflows.add({
        workflowType: WORKFLOW_TYPE.ORDER_PAYMENT,
        resourceType: WORKFLOW_RESOURCE_TYPE.ORDER,
        resourceId: order.id,
        state: ORDER_PAYMENT_STATE.READY,
        context: {},
        createdBy: actorId,
        updatedBy: actorId,
      });
    } catch (error) {
      const raced = error instanceof DatabaseError ? await find() : undefined;
      if (raced) {
        return raced;
      }
      throw error;
    }
  }

  private async ownedOrder(actorId: number, orderId: number): Promise<OrderRow> {
    const order = await this.database.dao.orders.getById(orderId);
    if (!order || order.userIdentityId !== actorId) {
      throw new DomainError(ERROR_CODE.ORDER_NOT_FOUND, 'Order not found');
    }
    return order;
  }

  private notPayable(): DomainError {
    return new DomainError(
      ERROR_CODE.PAYMENT_ORDER_NOT_PAYABLE,
      'Order is not waiting for payment',
    );
  }
}
