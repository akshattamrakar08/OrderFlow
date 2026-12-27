import type { Request } from 'express';
import type { Transaction, UserIdentityRow } from '@datastore';
import { BEHAVIOUR_TYPE } from '@datastore';

export type SignInPersona = Exclude<BEHAVIOUR_TYPE, BEHAVIOUR_TYPE.SYSTEM>;

export interface SessionUser {
  identityId: number;
  cognitoSub: string;
  persona: SignInPersona;
  profileId: number;
}

export interface AuthenticatedRequest extends Request {
  user?: SessionUser;
}

export interface UserDetailsChanges {
  fullName?: string;
  dateOfBirth?: string;
  locale?: string;
  currencyCode?: string;
  timeZone?: string;
}

export interface RegisterUserInput extends UserDetailsChanges {
  persona: SignInPersona;
  email?: string;
  phoneNumber?: string;
  password: string;
}

export interface ProfileContext {
  identity: UserIdentityRow;
  actorId: number;
}

export type ProfileFactory = (transaction: Transaction, context: ProfileContext) => Promise<number>;

export interface RegisteredUser {
  identity: UserIdentityRow;
  profileId: number;
}

export interface DeletableUser {
  identityId: number;
  cognitoSub: string;
  persona: SignInPersona;
}
