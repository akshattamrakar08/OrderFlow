import { CognitoIdentityProviderClient } from '@aws-sdk/client-cognito-identity-provider';
import { Module } from '@nestjs/common';
import { createRemoteKeys, JwtVerifier, TOKEN_USE } from '@utility/auth';
import { ConfigModule } from '../config/config.module';
import { CONFIG_TOKEN } from '../config/enums/config.enum';
import { AppConfig } from '../config/interfaces/app-config.interface';
import { DatastoreModule } from '../datastore/datastore.module';
import { VerificationModule } from '../verification/verification.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { CognitoIdentityProvider } from './identity-provider/cognito.identity-provider';
import { IdentityProvider } from './identity-provider/identity-provider';
import { SessionCookies } from './session-cookies.service';
import { SystemActorService } from './system-actor.service';
import { UserSessionService } from './user-session.service';
import { UsersService } from './users.service';

/**
 * Users and sign-in for every kind of user: Cognito (`IdentityProvider`), token checking
 * (`JwtVerifier`), the session lookup, the cookies, `/auth/*`, and `UsersService`. Request-level
 * checks are in the `access` module, which uses what this one exports.
 */
@Module({
  imports: [ConfigModule, DatastoreModule, VerificationModule],
  controllers: [AuthController],
  providers: [
    {
      provide: IdentityProvider,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: ({ auth }: AppConfig): IdentityProvider =>
        new CognitoIdentityProvider(
          new CognitoIdentityProviderClient({
            region: auth.cognito.region,
            ...(auth.cognito.endpoint && { endpoint: auth.cognito.endpoint }),
          }),
          { userPoolId: auth.cognito.userPoolId, clientId: auth.cognito.clientId },
        ),
    },
    {
      provide: JwtVerifier,
      inject: [CONFIG_TOKEN.APP_CONFIG],
      useFactory: ({ auth }: AppConfig): JwtVerifier =>
        new JwtVerifier({
          issuer: auth.cognito.issuer,
          clientId: auth.cognito.clientId,
          tokenUse: TOKEN_USE.ACCESS,
          keys: createRemoteKeys(`${auth.cognito.issuer}/.well-known/jwks.json`),
        }),
    },
    SessionCookies,
    SystemActorService,
    UserSessionService,
    AuthService,
    UsersService,
  ],
  exports: [UsersService, SessionCookies, JwtVerifier, UserSessionService],
})
export class UsersModule {}
