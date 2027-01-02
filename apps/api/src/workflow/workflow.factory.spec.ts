import { OUTBOX_EVENT_TYPE, WORKFLOW_TYPE } from '@datastore';
import type { Workflow } from './interfaces/workflow.interface';
import { WorkflowFactory } from './workflow.factory';

const make = (events: OUTBOX_EVENT_TYPE[]): Workflow => ({
  type: WORKFLOW_TYPE.ORDER_PAYMENT,
  events,
  handle: jest.fn(),
});

describe('WorkflowFactory', () => {
  it('finds the workflow by the event it claims', () => {
    const paying = make([OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]);
    const factory = new WorkflowFactory([paying]);
    expect(factory.for(OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED)).toBe(paying);
    expect(factory.for(OUTBOX_EVENT_TYPE.ORDER_CREATED)).toBeUndefined();
  });

  it('refuses two workflows that claim one event', () => {
    expect(
      () =>
        new WorkflowFactory([
          make([OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]),
          make([OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED]),
        ]),
    ).toThrow(/PAYMENT_SUCCEEDED/);
  });
});
