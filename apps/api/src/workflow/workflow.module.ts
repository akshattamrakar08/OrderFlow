import { Module } from '@nestjs/common';
import { ConfigModule } from '../config/config.module';
import { DatastoreModule } from '../datastore/datastore.module';
import { InventoryModule } from '../inventory/inventory.module';
import { MessagingModule } from '../messaging/messaging.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { WORKFLOW_TOKEN } from './enums/workflow.enum';
import type { Workflow } from './interfaces/workflow.interface';
import { OrderPaymentWorkflow } from './order-payment.workflow';
import { WorkflowController } from './workflow.controller';
import { WorkflowFactory } from './workflow.factory';
import { WorkflowMessageHandler } from './workflow-message.handler';
import { WorkflowService } from './workflow.service';

/**
 * To add a kind of workflow: write a class implementing `Workflow`, provide it here and add it
 * to the `WORKFLOW_TOKEN.WORKFLOWS` list. The factory finds it by the events it claims.
 */
@Module({
  imports: [ConfigModule, DatastoreModule, MessagingModule, InventoryModule, RealtimeModule],
  controllers: [WorkflowController],
  providers: [
    OrderPaymentWorkflow,
    {
      provide: WORKFLOW_TOKEN.WORKFLOWS,
      inject: [OrderPaymentWorkflow],
      useFactory: (...workflows: Workflow[]): Workflow[] => workflows,
    },
    WorkflowFactory,
    WorkflowService,
    WorkflowMessageHandler,
  ],
})
export class WorkflowModule {}
