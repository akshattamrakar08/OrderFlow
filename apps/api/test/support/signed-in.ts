import { BEHAVIOUR_TYPE } from '@datastore';
import { JwtVerifier } from '@utility/auth';
import { COOKIE_NAME } from '../../src/users/enums/auth.enum';
import { UserSessionService } from '../../src/users/user-session.service';

export const SIGNED_IN_USER = {
  identityId: 80_000_000_000_100,
  cognitoSub: 'sub-1',
  persona: BEHAVIOUR_TYPE.CUSTOMER,
  profileId: 90_000_000_000_100,
};

export const SIGNED_IN_COOKIE = `${COOKIE_NAME.ACCESS_TOKEN}=access-jwt`;

/** Makes the cookie above a valid session for SIGNED_IN_USER, without Cognito or a database. */
export function signedInOverrides(): { provide: unknown; useValue: unknown }[] {
  return [
    {
      provide: JwtVerifier,
      useValue: { verify: () => Promise.resolve({ subject: 'sub-1', groups: ['customer'] }) },
    },
    { provide: UserSessionService, useValue: { resolve: () => Promise.resolve(SIGNED_IN_USER) } },
  ];
}
