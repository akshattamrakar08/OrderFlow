import { CONSUMER, OUTBOX_EVENT_TYPE } from '@datastore';
import { WorkflowMessageHandler } from './workflow-message.handler';

describe('WorkflowMessageHandler', () => {
  it('registers itself and hands an event to the workflow that claims it', async () => {
    const workflow = { handle: jest.fn().mockResolvedValue(undefined) };
    const factory = { for: jest.fn().mockReturnValue(workflow) };
    const consumers = { register: jest.fn() };
    const handler = new WorkflowMessageHandler(factory as never, consumers as never);
    handler.onModuleInit();
    expect(consumers.register).toHaveBeenCalledWith(handler);
    expect(handler.consumer).toBe(CONSUMER.WORKFLOW_WORKER);
    const event = { type: OUTBOX_EVENT_TYPE.PAYMENT_SUCCEEDED };
    const context = {} as never;
    await handler.handle(event as never, context);
    expect(workflow.handle).toHaveBeenCalledWith(event, context);
  });

  it('ignores an event no workflow claims', async () => {
    const handler = new WorkflowMessageHandler({ for: () => undefined } as never, {} as never);
    await expect(
      handler.handle({ type: OUTBOX_EVENT_TYPE.ORDER_CREATED } as never, {} as never),
    ).resolves.toBeUndefined();
  });
});
