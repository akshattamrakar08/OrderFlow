import { Injectable, OnModuleInit } from '@nestjs/common';
import type { OutboxEventRow } from '@datastore';
import { CONSUMER, SYSTEM_COMPONENT } from '@datastore';
import { QUEUE } from '../messaging/enums/messaging.enum';
import type { HandlerContext, MessageHandler } from '../messaging/interfaces/messaging.interface';
import { MessageConsumer } from '../messaging/message-consumer.service';
import { WorkflowFactory } from './workflow.factory';

/** Gives each event on the workflow queue to the workflow it moves. */
@Injectable()
export class WorkflowMessageHandler implements MessageHandler, OnModuleInit {
  readonly queue = QUEUE.WORKFLOW;
  readonly consumer = CONSUMER.WORKFLOW_WORKER;
  readonly component = SYSTEM_COMPONENT.WORKFLOW_WORKER;

  constructor(
    private readonly workflows: WorkflowFactory,
    private readonly consumers: MessageConsumer,
  ) {}

  onModuleInit(): void {
    this.consumers.register(this);
  }

  handle(event: OutboxEventRow, context: HandlerContext): Promise<void> {
    return this.workflows.for(event.type)?.handle(event, context) ?? Promise.resolve();
  }
}
