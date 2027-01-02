import { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import { DomainError, ERROR_CODE } from '@utility/errors';
import { Subscription } from 'rxjs';
import { RawData, WebSocket, WebSocketServer } from 'ws';
import type { SessionUser } from '../users/interfaces/users.interface';
import {
  REALTIME_ACTION,
  REALTIME_CLOSE,
  REALTIME_MESSAGE,
  REALTIME_PATH,
  REALTIME_TIMING,
} from './enums/realtime.enum';
import type { ErrorMessage, OrderUpdateMessage } from './interfaces/realtime.interface';
import { OrderUpdatesFeed } from './order-updates.feed';
import { OrderUpdatesService } from './order-updates.service';

const HTTP_UNAUTHORIZED = 'HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n';

/**
 * Pushes an order's status and its payment's status to the browser the moment they change, so the
 * page never has to ask again. One WebSocket per browser tab, on the API's own port and TLS. It is
 * opened with the session cookie like any other request, and a connection may only watch orders of
 * the user it belongs to. Every message is the order and payment as they are now, read after the
 * change committed; a browser that reconnects gets the current state first, so nothing is missed.
 */
@Injectable()
export class OrderUpdatesGateway implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(OrderUpdatesGateway.name);
  private readonly server = new WebSocketServer({ noServer: true });
  private pinger?: NodeJS.Timeout;

  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly updates: OrderUpdatesService,
    private readonly feed: OrderUpdatesFeed,
  ) {}

  onApplicationBootstrap(): void {
    const http = this.adapterHost.httpAdapter.getHttpServer() as import('node:http').Server;
    http.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
      if (request.url?.split('?')[0] !== String(REALTIME_PATH.ORDER_UPDATES)) {
        return;
      }
      void this.accept(request, socket, head);
    });
    this.pinger = setInterval(() => this.ping(), REALTIME_TIMING.PING_INTERVAL_MS);
    this.pinger.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.pinger);
    this.server.clients.forEach((client) => client.close(REALTIME_CLOSE.GOING_AWAY));
    this.server.close();
  }

  private async accept(request: IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    let user: SessionUser;
    try {
      user = await this.updates.authenticate(request.headers.cookie);
    } catch {
      socket.write(HTTP_UNAUTHORIZED);
      socket.destroy();
      return;
    }
    this.server.handleUpgrade(request, socket, head, (client) => this.serve(client, user));
  }

  private serve(client: WebSocket, user: SessionUser): void {
    const watching = new Map<number, Subscription>();
    (client as WebSocket & { alive?: boolean }).alive = true;
    client.on('pong', () => ((client as WebSocket & { alive?: boolean }).alive = true));
    client.on('message', (data) => void this.onMessage(client, user, watching, data));
    client.on('close', () => watching.forEach((subscription) => subscription.unsubscribe()));
    client.on('error', (error) => this.logger.warn(`WebSocket error: ${error.message}`));
  }

  private async onMessage(
    client: WebSocket,
    user: SessionUser,
    watching: Map<number, Subscription>,
    data: RawData,
  ): Promise<void> {
    const request = this.parse(data);
    if (!request) {
      return;
    }
    const orderId = Number(request.orderId);
    if (
      !Number.isSafeInteger(orderId) ||
      (watching.size >= REALTIME_TIMING.MAX_WATCHED_ORDERS && !watching.has(orderId))
    ) {
      this.send(client, { type: REALTIME_MESSAGE.ERROR, code: ERROR_CODE.ORDER_NOT_FOUND });
      return;
    }
    if (!watching.has(orderId)) {
      watching.set(
        orderId,
        this.feed.watch(orderId).subscribe(() => void this.push(client, user, orderId)),
      );
    }
    await this.push(client, user, orderId);
  }

  private async push(client: WebSocket, user: SessionUser, orderId: number): Promise<void> {
    try {
      const snapshot = await this.updates.snapshot(user.identityId, orderId);
      this.send(client, { type: REALTIME_MESSAGE.ORDER_UPDATE, ...snapshot });
    } catch (error) {
      const code = error instanceof DomainError ? error.code : ERROR_CODE.INTERNAL_ERROR;
      this.send(client, { type: REALTIME_MESSAGE.ERROR, code, orderId: String(orderId) });
    }
  }

  private parse(data: RawData): { orderId?: unknown } | undefined {
    try {
      const message = JSON.parse(data.toString()) as { action?: string; orderId?: unknown };
      return message.action === String(REALTIME_ACTION.WATCH) ? message : undefined;
    } catch {
      return undefined;
    }
  }

  private send(client: WebSocket, message: OrderUpdateMessage | ErrorMessage): void {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify(message));
    }
  }

  private ping(): void {
    this.server.clients.forEach((client) => {
      const tracked = client as WebSocket & { alive?: boolean };
      if (tracked.alive === false) {
        client.terminate();
        return;
      }
      tracked.alive = false;
      client.ping();
    });
  }
}
