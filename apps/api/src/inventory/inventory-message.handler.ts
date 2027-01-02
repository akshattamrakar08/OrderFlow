import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import type { DatabaseConnection, OutboxEventRow } from '@datastore';
import { CONSUMER, OUTBOX_EVENT_TYPE, SYSTEM_COMPONENT } from '@datastore';
import { addOrderEvent } from '../common/order-event';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import { QUEUE } from '../messaging/enums/messaging.enum';
import type { HandlerContext, MessageHandler } from '../messaging/interfaces/messaging.interface';
import { MessageConsumer } from '../messaging/message-consumer.service';
import { InventoryReservationService } from './inventory-reservation.service';

/**
 * Does what the workflow asks of the stock. A commit or release request changes the units and
 * says so with a new event, in the same transaction, so the workflow hears about it exactly when
 * it is true. Any other event on the queue is not ours and is ignored.
 */
@Injectable()
export class InventoryMessageHandler implements MessageHandler, OnModuleInit {
  readonly queue = QUEUE.INVENTORY;
  readonly consumer = CONSUMER.INVENTORY_WORKER;
  readonly component = SYSTEM_COMPONENT.INVENTORY_WORKER;

  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    private readonly reservations: InventoryReservationService,
    private readonly consumers: MessageConsumer,
  ) {}

  onModuleInit(): void {
    this.consumers.register(this);
  }

  async handle(event: OutboxEventRow, { transaction, actorId }: HandlerContext): Promise<void> {
    const steps: Partial<Record<OUTBOX_EVENT_TYPE, () => Promise<OUTBOX_EVENT_TYPE>>> = {
      [OUTBOX_EVENT_TYPE.INVENTORY_COMMIT_REQUESTED]: async () => {
        await this.reservations.commit(event.resourceId, actorId, transaction);
        return OUTBOX_EVENT_TYPE.INVENTORY_COMMITTED;
      },
      [OUTBOX_EVENT_TYPE.INVENTORY_RELEASE_REQUESTED]: async () => {
        await this.reservations.release(event.resourceId, actorId, transaction);
        return OUTBOX_EVENT_TYPE.INVENTORY_RELEASED;
      },
    };
    const step = steps[event.type];
    if (!step) {
      return;
    }
    const type = await step();
    await addOrderEvent(
      this.database.dao,
      { type, orderId: event.resourceId, actorId },
      transaction,
    );
  }
}
