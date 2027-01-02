import { Inject, Injectable } from '@nestjs/common';
import type { DatabaseConnection } from '@datastore';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { JwtVerifier } from '@utility/auth';
import { DATASTORE_TOKEN } from '../datastore/enums/datastore.enum';
import type { SessionUser } from '../users/interfaces/users.interface';
import { SessionCookies } from '../users/session-cookies.service';
import { UserSessionService } from '../users/user-session.service';
import type { OrderSnapshot } from './interfaces/realtime.interface';

@Injectable()
export class OrderUpdatesService {
  constructor(
    @Inject(DATASTORE_TOKEN.DATABASE) private readonly database: DatabaseConnection,
    private readonly cookies: SessionCookies,
    private readonly verifier: JwtVerifier,
    private readonly sessions: UserSessionService,
  ) {}

  /** Who is on the other end of a connection, decided by the same session cookie as any request. */
  async authenticate(cookieHeader: string | undefined): Promise<SessionUser> {
    const accessToken = this.cookies.readAccessTokenFromHeader(cookieHeader);
    if (!accessToken) {
      throw new DomainError(ERROR_CODE.AUTH_TOKEN_MISSING, 'No access token cookie');
    }
    return this.sessions.resolve(await this.verifier.verify(accessToken));
  }

  /** The order and its payment now. Only the owner may ask; anyone else is told it does not exist. */
  async snapshot(actorId: number, orderId: number): Promise<OrderSnapshot> {
    const { orders, payments } = this.database.dao;
    const order = await orders.getById(orderId);
    if (!order || order.userIdentityId !== actorId) {
      throw new DomainError(ERROR_CODE.ORDER_NOT_FOUND, 'Order not found');
    }
    const payment = await payments.getByOrderId(orderId);
    return {
      orderId: String(order.id),
      orderStatus: order.status,
      paymentStatus: payment?.status ?? null,
    };
  }
}
