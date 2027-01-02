import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { WORKFLOW_RESOURCE_TYPE, WORKFLOW_TYPE } from '../../enums/database.enum';
import type { WorkflowChange, WorkflowsDao } from '../interfaces/workflows.dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { workflows } from '../schema/workflows.schema';
import type { NewWorkflowRow, WorkflowRow } from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class WorkflowsDrizzleDao extends BaseDao implements WorkflowsDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'workflows');
  }

  add(row: NewWorkflowRow, transaction?: Transaction): Promise<WorkflowRow> {
    return this.run(
      'add',
      { workflowType: row.workflowType, resourceId: row.resourceId },
      transaction,
      async () => {
        const [result] = await this.executor(transaction).insert(workflows).values(row);
        const [created] = await this.executor(transaction)
          .select()
          .from(workflows)
          .where(eq(workflows.id, result.insertId));
        return created;
      },
    );
  }

  getByResource(
    type: WORKFLOW_TYPE,
    resourceType: WORKFLOW_RESOURCE_TYPE,
    resourceId: number,
    transaction?: Transaction,
  ): Promise<WorkflowRow | undefined> {
    return this.run('getByResource', { type, resourceType, resourceId }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(workflows)
        .where(
          and(
            eq(workflows.workflowType, type),
            eq(workflows.resourceType, resourceType),
            eq(workflows.resourceId, resourceId),
            isNull(workflows.deletedAt),
          ),
        )
        .limit(1);
      return row;
    });
  }

  update(
    id: number,
    change: WorkflowChange,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('update', { id, to: change.to, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(workflows)
        .set({
          state: change.to,
          version: sql`${workflows.version} + 1`,
          updatedBy: actorId,
          ...(change.context && {
            context: sql`JSON_MERGE_PATCH(${workflows.context}, ${JSON.stringify(change.context)})`,
          }),
          ...(change.completed && { completedAt: new Date() }),
        })
        .where(
          and(
            eq(workflows.id, id),
            inArray(workflows.state, [...change.from]),
            isNull(workflows.deletedAt),
          ),
        );
      return affectedRows(result) > 0;
    });
  }
}
