import { BEHAVIOUR_TYPE } from '@datastore';
import { IDENTITY_GROUP } from '../enums/auth.enum';
import type { SignInPersona } from '../interfaces/users.interface';

const SECONDS_PER_DAY = 24 * 60 * 60;

export const REFRESH_COOKIE_MAX_AGE_SECONDS = 30 * SECONDS_PER_DAY;
export const REFRESH_COOKIE_PATH = '/auth';
export const ACCESS_COOKIE_PATH = '/';

/**
 * The Cognito group each kind of user belongs to. To add a kind of user: add a `BEHAVIOUR_TYPE`
 * value, a group here, the group in Terraform, a profile table, and a check in `PROFILE_CHECKS`.
 */
export const GROUP_BY_PERSONA: Record<SignInPersona, IDENTITY_GROUP> = {
  [BEHAVIOUR_TYPE.CUSTOMER]: IDENTITY_GROUP.CUSTOMER,
};

export const PERSONA_BY_GROUP: ReadonlyMap<string, SignInPersona> = new Map(
  Object.entries(GROUP_BY_PERSONA).map(([persona, group]) => [group, persona as SignInPersona]),
);
