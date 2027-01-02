import type { WORKFLOW_RESOURCE_TYPE, WORKFLOW_TYPE } from '../../enums/database.enum';
import type { NewWorkflowRow, WorkflowRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface WorkflowChange {
  /** The transition applies only if the workflow is in one of these states. */
  from: readonly string[];
  to: string;
  /** Merged into the stored context (keys given here replace the same keys there). */
  context?: Record<string, unknown>;
  /** Sets `completed_at`: the workflow has reached an end state. */
  completed?: boolean;
}

export interface WorkflowsDao {
  add(row: NewWorkflowRow, transaction?: Transaction): Promise<WorkflowRow>;
  getByResource(
    type: WORKFLOW_TYPE,
    resourceType: WORKFLOW_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<WorkflowRow | undefined>;
  /** Moves the workflow in one guarded statement; false if it was not in a `from` state. */
  update(
    id: number,
    change: WorkflowChange,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
}
