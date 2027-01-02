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
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import type { AppConfig } from '../config/interfaces/app-config.interface';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { OrderUpdatesFeed } from '../realtime/order-updates.feed';
import { InventoryReservationService } from '../inventory/inventory-reservation.service';
import type { HandlerContext } from '../messaging/interfaces/messaging.interface';
import {
  MILLIS,
  ORDER_PAYMENT_STATE,
  PAYMENT_OUTCOME,
  STOCK_STATUS,
  WORKFLOW_CONTEXT,
} from './enums/workflow.enum';
import type { Workflow } from './interfaces/workflow.interface';

type Step = (workflow: WorkflowRow, context: HandlerContext) => Promise<void>;

const { READY, RESERVED, CONFIRMING, CONFIRMED, CANCELLED, REFUND_PENDING, REFUNDED } =
  ORDER_PAYMENT_STATE;

/** A hold check that arrives this much early still counts as due (clocks differ a little). */
const DUE_TOLERANCE_MS = 1_000;

interface Move {
  from: ORDER_PAYMENT_STATE[];
  to: ORDER_PAYMENT_STATE;
  context?: Record<string, unknown>;
  completed?: boolean;
}

/**
 * Joins the two results an order waits for, the stock and the payment, and decides the outcome.
 * The results arrive as events, in any order and possibly twice, so every step is a guarded
 * change of state: a step that finds the workflow somewhere else does nothing.
 *
 * - paid while the stock is held: ask the inventory to commit it; when it has, confirm the order.
 * - payment failed or expired: release the stock and cancel the order.
 * - the hold runs out before payment ends (`STOCK_HOLD_CHECK`): release the stock, cancel the
 *   order and ask the provider to drop the payment. The hold is stretched once, to a cap, when the
 *   bank step starts (`PAYMENT_ACTION_REQUIRED`), because the customer is then not idle.
 * - paid after the order was cancelled: if the hold had only run out and the units are still on
 *   the shelf, take them again and confirm; otherwise the money goes back (`REFUND_PENDING`, then
 *   `REFUNDED` when the provider has refunded).
 */
@Injectable()
export class OrderPaymentWorkflow implements Workflow {
  readonly type = WORKFLOW_TYPE.ORDER_PAYMENT;
  private readonly logger = new Logger(OrderPaymentWorkflow.name);
  private readonly steps: Partial<Record<OUTBOX_EVENT_TYPE, Step>> = {
    [OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]: (workflow, context) => this.onPaid(workflow, context),
    [OUTBOX_EVENT_TYPE.PAYMENT_FAILED]: (workflow, context) =>
      this.onPaymentEnded(
        workflow,
        context,
        PAYMENT_OUTCOME.FAILED,
        ORDER_CANCEL_REASON.PAYMENT_FAILED,
      ),
    [OUTBOX_EVENT_TYPE.PAYMENT_EXPIRED]: (workflow, context) =>
      this.onPaymentEnded(
        workflow,
        context,
        PAYMENT_OUTCOME.EXPIRED,
        ORDER_CANCEL_REASON.PAYMENT_EXPIRED,
      ),
    [OUTBOX_EVENT_TYPE.PAYMENT_ACTION_REQUIRED]: (workflow, context) =>
      this.onActionRequired(workflow, context),
    [OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK]: (workflow, context) =>
      this.onHoldCheck(workflow, context),
    [OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED]: (workflow, context) =>
      this.onCommitted(workflow, context),
    [OUTBOX_EVENT_TYPE.INVENTORY_RELEASED]: (workflow, context) =>
      this.onReleased(workflow, context),
    [OUTBOX_EVENT_TYPE.PAYMENT_REFUNDED]: (workflow, context) => this.onRefunded(workflow, context),
  };
  readonly events = Object.keys(this.steps) as OUTBOX_EVENT_TYPE[];

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    @Inject(CONFIG_TOKEN.APP_CONFIG) private readonly config: AppConfig,
    private readonly reservations: InventoryReservationService,
    private readonly updates: OrderUpdatesFeed,
  ) {}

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
    await this.steps[event.type]?.(workflow, context);
  }

  private async onPaid(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    const paid = { [WORKFLOW_CONTEXT.PAYMENT_STATUS]: PAYMENT_OUTCOME.SUCCEEDED };
    if (workflow.state === RESERVED.valueOf()) {
      if (await this.move(workflow, context, { from: [RESERVED], to: CONFIRMING, context: paid })) {
        await this.emit(OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED, workflow, context);
      }
    } else if (workflow.state === CANCELLED.valueOf()) {
      await this.onPaidAfterCancel(workflow, context, paid);
    }
  }

  private async onPaidAfterCancel(
    workflow: WorkflowRow,
    context: HandlerContext,
    paid: Record<string, unknown>,
  ): Promise<void> {
    const holdRanOut =
      workflow.context[WORKFLOW_CONTEXT.CANCEL_REASON] === ORDER_CANCEL_REASON.HOLD_EXPIRED;
    const retaken =
      holdRanOut &&
      (await this.reservations.tryReserve(
        workflow.resourceId,
        context.actorId,
        context.transaction,
      ));
    if (retaken) {
      const moved = await this.move(workflow, context, {
        from: [CANCELLED],
        to: CONFIRMING,
        context: { ...paid, [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.RESERVED },
      });
      if (!moved) {
        throw new Error(`Order ${workflow.resourceId} changed while its stock was retaken`);
      }
      await this.emit(OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED, workflow, context);
      return;
    }
    if (
      await this.move(workflow, context, { from: [CANCELLED], to: REFUND_PENDING, context: paid })
    ) {
      await this.emit(OUTBOX_EVENT_TYPE.PAYMENT_REFUND_REQUESTED, workflow, context);
    }
  }

  private async onPaymentEnded(
    workflow: WorkflowRow,
    context: HandlerContext,
    outcome: PAYMENT_OUTCOME,
    reason: ORDER_CANCEL_REASON,
  ): Promise<void> {
    if (workflow.state !== RESERVED.valueOf() && workflow.state !== READY.valueOf()) {
      return;
    }
    await this.cancel(workflow, context, reason, {
      [WORKFLOW_CONTEXT.PAYMENT_STATUS]: outcome,
    });
  }

  private async onActionRequired(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    if (workflow.state !== RESERVED.valueOf()) {
      return;
    }
    const reservedAt = new Date(String(workflow.context[WORKFLOW_CONTEXT.RESERVED_AT])).getTime();
    const cap = reservedAt + this.config.workflow.stockHoldMaxSeconds * MILLIS.PER_SECOND;
    const current = new Date(String(workflow.context[WORKFLOW_CONTEXT.HOLD_EXPIRES_AT])).getTime();
    if (Number.isNaN(cap) || cap <= current) {
      return;
    }
    const dueAt = new Date(cap).toISOString();
    const moved = await this.move(workflow, context, {
      from: [RESERVED],
      to: RESERVED,
      context: {
        [WORKFLOW_CONTEXT.HOLD_EXPIRES_AT]: dueAt,
        [WORKFLOW_CONTEXT.HOLD_EXTENDED]: true,
      },
    });
    if (moved) {
      await this.emit(OUTBOX_EVENT_TYPE.STOCK_HOLD_CHECK, workflow, context, { dueAt });
    }
  }

  private async onHoldCheck(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    if (workflow.state !== RESERVED.valueOf()) {
      return;
    }
    const dueAt = new Date(String(workflow.context[WORKFLOW_CONTEXT.HOLD_EXPIRES_AT])).getTime();
    if (dueAt - Date.now() > DUE_TOLERANCE_MS) {
      return;
    }
    if (await this.cancel(workflow, context, ORDER_CANCEL_REASON.HOLD_EXPIRED, {})) {
      await this.emit(OUTBOX_EVENT_TYPE.PAYMENT_CANCEL_REQUESTED, workflow, context);
    }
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
    await this.database.dao.orders.transition(
      workflow.resourceId,
      [ORDER_STATUS.PENDING, ORDER_STATUS.CANCELLED],
      ORDER_STATUS.CONFIRMED,
      context.actorId,
      context.transaction,
    );
    await this.emit(OUTBOX_EVENT_TYPE.ORDER_CONFIRMED, workflow, context);
    context.afterCommit(() => this.updates.publish(workflow.resourceId));
  }

  private async onReleased(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    await this.move(workflow, context, {
      from: [workflow.state as ORDER_PAYMENT_STATE],
      to: workflow.state as ORDER_PAYMENT_STATE,
      context: { [WORKFLOW_CONTEXT.STOCK_STATUS]: STOCK_STATUS.RELEASED },
    });
  }

  private async onRefunded(workflow: WorkflowRow, context: HandlerContext): Promise<void> {
    await this.move(workflow, context, { from: [REFUND_PENDING], to: REFUNDED, completed: true });
  }

  /** Ends the order: cancels it, gives back the stock if it was held, and says why. */
  private async cancel(
    workflow: WorkflowRow,
    context: HandlerContext,
    reason: ORDER_CANCEL_REASON,
    learned: Record<string, unknown>,
  ): Promise<boolean> {
    const held = workflow.state === RESERVED.valueOf();
    const moved = await this.move(workflow, context, {
      from: [workflow.state as ORDER_PAYMENT_STATE],
      to: CANCELLED,
      completed: true,
      context: { ...learned, [WORKFLOW_CONTEXT.CANCEL_REASON]: reason },
    });
    if (!moved) {
      return false;
    }
    await this.database.dao.orders.transition(
      workflow.resourceId,
      [ORDER_STATUS.PENDING],
      ORDER_STATUS.CANCELLED,
      context.actorId,
      context.transaction,
    );
    if (held) {
      await this.emit(OUTBOX_EVENT_TYPE.INVENTORY_RELEASE_REQUESTED, workflow, context);
    }
    await this.emit(OUTBOX_EVENT_TYPE.ORDER_CANCELLED, workflow, context, { reason });
    context.afterCommit(() => this.updates.publish(workflow.resourceId));
    return true;
  }

  private emit(
    type: OUTBOX_EVENT_TYPE,
    workflow: WorkflowRow,
    { transaction, actorId }: HandlerContext,
    extra?: Record<string, string>,
  ): Promise<void> {
    return addOrderEvent(
      this.database.dao,
      { type, orderId: workflow.resourceId, actorId, extra },
      transaction,
    );
  }

  private move(
    workflow: WorkflowRow,
    { transaction, actorId }: HandlerContext,
    change: Move,
  ): Promise<boolean> {
    return this.database.dao.workflows.update(workflow.id, change, actorId, transaction);
  }
}
