import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { VERIFICATION_PURPOSE, VERIFICATION_RESOURCE_TYPE } from '../../enums/database.enum';
import { VERIFICATION_STATUS } from '../../enums/database.enum';
import type { VerificationChallengesDao } from '../interfaces/dao.interface';
import type { DatabaseLogger } from '../interfaces/database-logger.interface';
import { verificationChallenges } from '../schema/verification-challenges.schema';
import type {
  Changes,
  NewVerificationChallengeRow,
  VerificationChallengeRow,
} from '../types/row.type';
import type { Transaction } from '../types/transaction.type';
import { DrizzleDatabase } from '../utils/transaction.util';
import { BaseDao } from './base.dao';
import { affectedRows } from './dao.util';

export class VerificationChallengesDrizzleDao extends BaseDao implements VerificationChallengesDao {
  constructor(db: DrizzleDatabase, logger: DatabaseLogger) {
    super(db, logger, 'verification_challenges');
  }

  add(
    row: NewVerificationChallengeRow,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow> {
    return this.run(
      'add',
      { resourceType: row.resourceType, purpose: row.purpose },
      transaction,
      async () => {
        const executor = this.executor(transaction);
        const [result] = await executor.insert(verificationChallenges).values(row);
        const [inserted] = await executor
          .select()
          .from(verificationChallenges)
          .where(eq(verificationChallenges.id, result.insertId));
        return inserted;
      },
    );
  }

  getLatest(
    resourceType: VERIFICATION_RESOURCE_TYPE,
    resourceId: number,
    purpose: VERIFICATION_PURPOSE,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow | undefined> {
    return this.run('getLatest', { resourceType, purpose }, transaction, async () => {
      const [row] = await this.executor(transaction)
        .select()
        .from(verificationChallenges)
        .where(
          and(
            eq(verificationChallenges.resourceType, resourceType),
            eq(verificationChallenges.resourceId, resourceId),
            eq(verificationChallenges.purpose, purpose),
            isNull(verificationChallenges.deletedAt),
          ),
        )
        .orderBy(desc(verificationChallenges.id))
        .limit(1);
      return row;
    });
  }

  update(
    id: number,
    changes: Changes<NewVerificationChallengeRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean> {
    return this.run('update', { id, actorId }, transaction, async () => {
      const [result] = await this.executor(transaction)
        .update(verificationChallenges)
        .set({ ...changes, updatedBy: actorId })
        .where(
          and(
            eq(verificationChallenges.id, id),
            eq(verificationChallenges.status, VERIFICATION_STATUS.PENDING),
            isNull(verificationChallenges.deletedAt),
          ),
        );
      return affectedRows(result) > 0;
    });
  }

  updateAttempts(id: number, actorId: number, transaction?: Transaction): Promise<number> {
    return this.run('updateAttempts', { id, actorId }, transaction, async () => {
      const executor = this.executor(transaction);
      await executor
        .update(verificationChallenges)
        .set({ attempts: sql`${verificationChallenges.attempts} + 1`, updatedBy: actorId })
        .where(eq(verificationChallenges.id, id));
      const [row] = await executor
        .select({ attempts: verificationChallenges.attempts })
        .from(verificationChallenges)
        .where(eq(verificationChallenges.id, id));
      return row.attempts;
    });
  }
}
