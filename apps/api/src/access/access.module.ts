import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { AccessMiddleware } from './access.middleware';
import { ACCESS_TOKEN } from './access.enum';
import { DEFAULT_ACCESS_RULES } from './access-rules.constant';

/**
 * Applies `AccessMiddleware` to every route. It lives apart from `users` because it is a rule
 * about this API (which routes exist and who may call them), not about users.
 */
@Module({
  imports: [UsersModule],
  providers: [AccessMiddleware, { provide: ACCESS_TOKEN.RULES, useValue: DEFAULT_ACCESS_RULES }],
})
export class AccessModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(AccessMiddleware).forRoutes({ path: '{*path}', method: RequestMethod.ALL });
  }
}
