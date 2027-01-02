import { Inject, Injectable } from '@nestjs/common';
import type { OUTBOX_EVENT_TYPE } from '@datastore';
import { WORKFLOW_TOKEN } from './enums/workflow.enum';
import type { Workflow } from './interfaces/workflow.interface';

/** Finds the workflow an event moves. Two workflows claiming one event stop the application from starting. */
@Injectable()
export class WorkflowFactory {
  private readonly byEvent = new Map<OUTBOX_EVENT_TYPE, Workflow>();

  constructor(@Inject(WORKFLOW_TOKEN.WORKFLOWS) workflows: Workflow[]) {
    for (const workflow of workflows) {
      for (const event of workflow.events) {
        if (this.byEvent.has(event)) {
          throw new Error(`Two workflows claim the event ${event}`);
        }
        this.byEvent.set(event, workflow);
      }
    }
  }

  for(event: OUTBOX_EVENT_TYPE): Workflow | undefined {
    return this.byEvent.get(event);
  }
}
