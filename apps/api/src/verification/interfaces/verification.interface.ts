import type {
  NOTIFICATION_CHANNEL,
  VERIFICATION_PURPOSE,
  VERIFICATION_RESOURCE_TYPE,
  VerificationChallengeRow,
} from '@datastore';

/** What is being verified, and why. */
export interface VerificationSubject {
  resourceType: VERIFICATION_RESOURCE_TYPE;
  resourceId: number;
  purpose: VERIFICATION_PURPOSE;
}

export interface IssuedCode {
  /** The code in plain text. It goes into the event that sends it and is never stored or logged. */
  code: string;
  challenge: VerificationChallengeRow;
  expiresAt: Date;
}

export interface IssueOptions {
  channel: NOTIFICATION_CHANNEL;
  actorId: number;
}
