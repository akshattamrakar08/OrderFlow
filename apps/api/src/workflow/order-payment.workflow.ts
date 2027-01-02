import { Inject, Injectable, Logger } from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow, WorkflowRow } from '@datastore';
import {
  ORDER_CANCEL_REASON,
  ORDER_STATUS,
  OUTBOX_EVENT_TYPE,
  WORKFLOW_RESOURCE_TYPE,
  WORKFLOW_TYPE,
} from '@datastore';
import { addOrderEvent } from '../common/order-event';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { HandlerContext } from '../messaging/interfaces/messaging.interface';
import {
  ORDER_PAYMENT_STATE,
  PAYMENT_OUTCOME,
  STOCK_STATUS,
  WORKFLOW_CONTEXT,
} from './enums/workflow.enum';
import type { Workflow } from './interfaces/workflow.interface';

type Step = (
  workflow: WorkflowRow,
  event: OutboxEventRow,
  context: HandlerContext,
) => Promise<void>;

const { READY, RESERVED, CONFIRMING, CONFIRMED, CANCELLED, REFUND_PENDING } = ORDER_PAYMENT_STATE;

/**
 * Joins the two results an order waits for, the stock and the payment, and decides the outcome.
 * The results arrive as events, in any order and possibly twice, so every step is a guarded
 * change of state: a step that finds the workflow somewhere else does nothing.
 *
 * - paid while the stock is held: ask the inventory to commit it; when it has, confirm the order.
 * - payment failed or expired: ask the inventory to release the stock and cancel the order.
 * - paid after the order was cancelled (the hold ran out): the money must go back, so the
 *   workflow moves to `REFUND_PENDING`.
 */
@Injectable()
export class OrderPaymentWorkflow implements Workflow {
  readonly type = WORKFLOW_TYPE.ORDER_PAYMENT;
  private readonly logger = new Logger(OrderPaymentWorkflow.name);
  private readonly steps: Partial<Record<OUTBOX_EVENT_TYPE, Step>> = {
    [OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]: (workflow, _event, context) =>
      this.onPaid(workflow, context),
    [OUTBOX_EVENT_TYPE.PAYMENT_FAILED]: (workflow, _event, context) =>
      this.onPaymentEnded(
        workflow,
        context,
        PAYMENT_OUTCOME.FAILED,
        ORDER_CANCEL_REASON.PAYMENT_FAILED,
      ),
    [OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED]: (workflow, _event, context) =>
      this.onPaymentEnded(
        workflow,
        context,
        PAYMENT_OUTCOME.EXPIRED,
        ORDER_CANCEL_REASON.PAYMENT_EXPIRED,
      ),
    [OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED]: (workflow, _event, context) =>
      this.onCommitted(workflow, context),
    [OUTBOX_EVENT_TYPE.INVENTORY_RELEASED]: (workflow, _event, context) =>
      this.onReleased(workflow, context),
  };
  readonly events = Object.keys(this.steps) as OUTBOX_EVENT_TYPE[];

  constructor(@Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection) {}

  async handle(event: OutboxEventRow, context: HandlerContext): Promise<void> {
    const workflow = await this.database.dao.workflows.getByResource(
      this.type,
      WORKFLOW_RESOURCE_TYPE.ORDER,
      event.resourceId,
      context.transaction,
    );
    if (!workflow) {
      this.logger.debug(`Order ${event.resourceId} has no workflow, ${event.type} ignored`);
      return;
    }
    await this.steps[event.type]?.(workflow, event, context);
  }

  private async onPaid(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    const { transaction, actorId } = context;
    const paid = { [WORKFLOW_CONTEXT.PAYMENT_STATUS]: PAYMENT_OUTCOME.SUCCEEDED };
    if (workflow.state === RESERVED.valueOf()) {
      const moved = await this.move(workflow, context, {
        from: [RESERVED],
        to: CONFIRMING,
        context: paid,
      });
      if (moved) {
        await addOrderEvent(
          this.database.dao,
          {
            type: OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED,
            orderId: workflow.resourceId,
            actorId,
          },
          transaction,
        );
      }
    } else if (workflow.state === CANCELLED.valueOf()) {
      await this.move(workflow, context, { from: [CANCELLED], to: REFUND_PENDING, context: paid });
    }
  }

  private async onPaymentEnded(
    workflow: WorkflowRow,
    context: HandlerContext,
    outcome: PAYMENT_OUTCOME,
    reason: ORDER_CANCEL_REASON,
  ): Promise<void> {
    const held = workflow.state === RESERVED.valueOf();
    if (!held && workflow.state !== READY.valueOf()) {
      return;
    }
    const { transaction, actorId } = context;
    const moved = await this.move(workflow, context, {
      from: [workflow.state as ORDER_PAYMENT_STATE],
      to: CANCELLED,
      completed: true,
      context: {
        [WORKFLOW_CONTEXT.PAYMENT_STATUS]: outcome,
        [WORKFLOW_CONTEXT.CANCEL_REASON]: reason,
      },
    });
    if (!moved) {
      return;
    }
    await this.database.dao.orders.transition(
      workflow.resourceId,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CANCELLED,
      actorId,
      transaction,
    );
    const orderId = workflow.resourceId;
    if (held) {
      await addOrderEvent(
        this.database.dao,
        { type: OUTBOX_EVENT_TYPE.INVENTORY_RELEASE_REQUESTED, orderId, actorId },
        transaction,
      );
    }
    await addOrderEvent(
      this.database.dao,
      { type: OUTBOX_EVENT_TYPE.ORDER_CANCELLED, orderId, actorId, extra: { reason } },
      transaction,
    );
  }

  private async onCommitted(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    const moved = await this.move(workflow, context, {
      from: [CONFIRMING],
      to: CONFIRMED,
      completed: true,
      context: { [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.COMMITTED },
    });
    if (!moved) {
      return;
    }
    const { transaction, actorId } = context;
    await this.database.dao.orders.transition(
      workflow.resourceId,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CONFIRMED,
      actorId,
      transaction,
    );
    await addOrderEvent(
      this.database.dao,
      { type: OUTBOX_EVENT_TYPE.ORDER_CONFIRMED, orderId: workflow.resourceId, actorId },
      transaction,
    );
  }

  private async onReleased(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    await this.move(workflow, context, {
      from: [CANCELLED, REFUND_PENDING],
      to: workflow.state as ORDER_PAYMENT_STATE,
      context: { [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.RELEASED },
    });
  }

  private move(
    workflow: WorkflowRow,
    { transaction, actorId }: HandlerContext,
    change: {
      from: ORDER_PAYMENT_STATE[];
      to: ORDER_PAYMENT_STATE;
      context?: Record<string, unknown>;
      completed?: boolean;
    },
  ): Promise<boolean> {
    return this.database.dao.workflows.update(workflow.id, change, actorId, transaction);
  }
}
