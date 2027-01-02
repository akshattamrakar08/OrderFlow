import type { VERIFICATION_PURPOSE, VERIFICATION_RESOURCE_TYPE } from '../../enums/database.enum';
import type {
  Changes,
  NewVerificationChallengeRow,
  VerificationChallengeRow,
} from '../types/row.type';
import type { Transaction } from '../types/transaction.type';

export interface VerificationChallengesDao {
  add(
    row: NewVerificationChallengeRow,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow>;
  /** The newest challenge for this resource and purpose, whatever its state. */
  getLatest(
    resourceType: VERIFICATION_RESOURCE_TYPE,
    resourceId: number,
    purpose: VERIFICATION_PURPOSE,
    transaction?: Transaction,
  ): Promise<VerificationChallengeRow | undefined>;
  /** Changes a challenge that is still PENDING; false if it is not (already used, locked, replaced). */
  update(
    id: number,
    changes: Changes<NewVerificationChallengeRow>,
    actorId: number,
    transaction?: Transaction,
  ): Promise<boolean>;
  /** Counts one wrong guess and returns how many there are now; the count cannot be lost to a race. */
  updateAttempts(id: number, actorId: number, transaction?: Transaction): Promise<number>;
}
