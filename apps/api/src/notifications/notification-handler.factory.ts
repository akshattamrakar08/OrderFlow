import { Inject, Injectable } from '@nestjs/common';
import type { OUTBOX_EVENT_TYPE } from '@datastore';
import { NOTIFICATION_HANDLERS } from './enums/notifications.enum';
import type { NotificationHandler } from './interfaces/notifications.interface';

/**
 * Finds the handler for an event type. Each handler says which events it knows
 * (`NotificationHandler.events`), so a new group of events is a new class added to the module's
 * `NOTIFICATION_HANDLERS` list and nothing else changes. Two handlers claiming one event is a
 * mistake, and the application refuses to start.
 */
@Injectable()
export class NotificationHandlerFactory {
  private readonly byEvent = new Map<OUTBOX_EVENT_TYPE, NotificationHandler>();

  constructor(@Inject(NOTIFICATION_HANDLERS) handlers: NotificationHandler[]) {
    for (const handler of handlers) {
      for (const type of handler.events) {
        if (this.byEvent.has(type)) {
          throw new Error(`Two notification handlers claim the event ${type}`);
        }
        this.byEvent.set(type, handler);
      }
    }
  }

  for(type: OUTBOX_EVENT_TYPE): NotificationHandler | undefined {
    return this.byEvent.get(type);
  }
}
