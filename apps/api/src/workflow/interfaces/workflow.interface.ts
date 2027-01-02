import type { OUTBOX_EVENT_TYPE, OutboxEventRow, WORKFLOW_TYPE } from '@datastore';
import type { HandlerContext } from '../../messaging/interfaces/messaging.interface';

/**
 * One kind of workflow. It says which events move it and what each does. Adding a kind is a new
 * class implementing this, a value in `WORKFLOW_TYPE`, and an entry in the module's list.
 */
export interface Workflow {
  readonly type: WORKFLOW_TYPE;
  readonly events: readonly OUTBOX_EVENT_TYPE[];
  handle(event: OutboxEventRow, context: HandlerContext): Promise<void>;
}
