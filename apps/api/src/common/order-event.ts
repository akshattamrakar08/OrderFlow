import type { DataAccess, OUTBOX_EVENT_TYPE, Transaction } from '@datastore';
import { RESOURCE_TYPE } from '@datastore';
import { currentTraceparent } from '@utility/telemetry';

/**
 * Writes an outbox event about an order. Call it inside the transaction that made the change, so
 * the change and the event are saved together. The payload always names the order.
 */
export function addOrderEvent(
  dao: Pick<DataAccess, 'outboxEvents'>,
  event: {
    type: OUTBOX_EVENT_TYPE;
    orderId: number;
    actorId: number;
    extra?: Record<string, string>;
  },
  transaction: Transaction,
): Promise<void> {
  return dao.outboxEvents.add(
    {
      resourceType: RESOURCE_TYPE.ORDER,
      resourceId: event.orderId,
      type: event.type,
      payload: { orderId: String(event.orderId), ...event.extra },
      traceContext: currentTraceparent(),
      createdBy: event.actorId,
      updatedBy: event.actorId,
    },
    transaction,
  );
}
