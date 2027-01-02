# API (`apps/api`)

NestJS REST API. It connects to MySQL and Valkey (the cache) at startup and exposes two health endpoints:

| Endpoint            | Meaning                                                                                                                                                                                                                                                                     |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`       | Liveness: the process is up. Returns `{"status":"OK"}`.                                                                                                                                                                                                                     |
| `GET /health/ready` | Readiness: MySQL and Valkey answer. Returns `{"status":"OK","database":"UP","cache":"UP"}`, or HTTP 503 with the failing dependency marked `DOWN`. Once shutdown starts it returns 503 `{"status":"SHUTTING_DOWN","database":"UNKNOWN","cache":"UNKNOWN"}` without probing. |

## Prerequisites

- Node.js 24 (`.nvmrc` pins it)
- Yarn 4 (via Corepack: `corepack enable`)

## Start

The API needs MySQL (with the users created) and Valkey running, so set up the infrastructure first (see the root README, steps 2 to 4).

From the repository root:

```bash
yarn install
cp .env.example .env   # first time only
yarn start:api:dev     # watch mode; loads .env automatically
```

Check it:

```bash
curl http://localhost:3000/health          # with HTTPS on: curl -k https://localhost:3000/health
curl http://localhost:3000/health/ready
```

To run it in a container instead (after Floci, Terraform, the users and the migrations are done):

```bash
docker compose up -d --build api
```

The image is built from `apps/api/Dockerfile` (multi-stage, runs as a non-root user, production dependencies only). The container reaches MySQL and Valkey through the Floci container and receives only the CRUD user's credentials. Stop it with `docker compose stop api`; it drains in-flight requests first.

The API fails to start, with a clear message, if the environment is invalid or MySQL or Valkey cannot be reached.

Run a production build instead:

```bash
yarn build
node --env-file=.env dist/apps/api/src/main.js
```

## API conventions

- **Docs:** Swagger UI at `/docs` and OpenAPI JSON at `/docs-json`, on the same address and scheme as the API: `https://localhost:3000/docs` when `TLS_KEY_PATH` and `TLS_CERT_PATH` are set (the default in `.env.example`, so the browser warns about the self-signed certificate once), `http://localhost:3000/docs` when they are not. Every endpoint and DTO is documented with Swagger decorators.
- **Validation:** a global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`, `transform`) validates every request DTO. Unknown properties are rejected.
- **Errors:** one shape for every failure: `{ code, status, message, details?, traceId? }`, sent as the response body. `code` is a stable four-digit error number (for example `1003` for not found) that clients use to choose their text; `message` is the translated text for that code; `details` lists one `{ field?, message }` per problem, such as each invalid field (code `1009`). Services throw `DomainError` with an `ERROR_CODE`, mapped to an HTTP status and a log level in two tables. Unexpected errors return a generic `1001` and are logged, never leaked.
- **Language:** messages are in English (US), the only supported language. The `x-lang` and `Accept-Language` headers are read; anything else answers in `en-US`.
- **Trace id:** every response, success or error, has an `x-trace-id` header. Quote it when reporting a problem: the same id is in the error body and in every log line (`trace_id`).
- **BIGINT values:** use `@BigIntString()` on DTO fields for ids and amounts. They are numbers inside the app and strings on the wire; invalid, negative, non-canonical or unsafe values are rejected. Responses are serialized through the global `ClassSerializerInterceptor`, so return DTO class instances.

## Users, customers and sign-in

**Confirming a new user is event based.** Cognito sends no email or message at all (users are created with `MessageAction=SUPPRESS` and a permanent password, and kept disabled at Cognito until confirmed, so no token can exist for an unconfirmed user). Registration writes, in one transaction, the identity (`PENDING_CONFIRMATION`), the profile, the code (`verification_challenges`, only an HMAC of it) and the outbox event `USER_REGISTERED`, whose payload carries the code. The outbox publisher emails it and then removes `code` from the event. `POST /customers/confirm` checks the code (`VerificationService`), enables the Cognito user, and in one transaction marks the code used, the identity `ACTIVE` and writes `USER_CONFIRMED` (the welcome email). Login before that answers `3005` and the web app sends the user to the code screen. `verification_challenges` is not only for emails: a `purpose` (`EMAIL_CONFIRMATION` today) and a `resource_type` (only `USER_IDENTITY` for now) and `resource_id` say what is being proved, so a password reset is a new purpose and no new table. The same `resource_type` / `resource_id` pair is on `outbox_events`, which now carries events for orders and for users.

The `users` module owns Cognito (Floci locally): registration, confirmation, sign-in, sessions and deleting an identity, for any kind of user. The customers module asks it to register or delete a user and adds only the customer details. A new kind of user is a new module that does the same. The API sets the session as `HttpOnly`, `Secure`, `SameSite=Strict` cookies and never returns a token. One middleware (`src/access`) checks every request against the table in `access-rules.constant.ts`: public routes need nothing, `/customers/me` needs a customer, and any route not in the table needs a signed-in user of any kind. `/customers/me` is always the signed-in customer, so there is no customer id in any URL.

| Method and path                       | Needs a session | What it does                                                                                                                                                                                               |
| ------------------------------------- | --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /customers/register`            | no              | Register with an email (required), a password and a name; a phone number is optional and the email is the sign-in name. Details such as locale, currency, time zone and notification choices are optional. |
| `POST /customers/confirm`             | no              | Confirm a registration with the 6 digit code we emailed. A wrong, unknown or used code all answer `3007`; five wrong guesses lock the code (`3010`).                                                       |
| `POST /customers/resend-confirmation` | no              | Send a new code (`identifier` only). Always answers `204`, so it does not tell which addresses exist; a second code within a minute is `3011`, more than five in an hour `3012`.                           |
| `POST /auth/login`                    | no              | Sign in with an email or phone number and a password. Sets the `orderflow_access` and `orderflow_refresh` cookies.                                                                                         |
| `POST /auth/refresh`                  | refresh cookie  | New access cookie.                                                                                                                                                                                         |
| `POST /auth/logout`                   | no              | Sign out everywhere and clear both cookies.                                                                                                                                                                |
| `GET /customers/me`                   | yes             | The signed-in customer.                                                                                                                                                                                    |
| `PATCH /customers/me`                 | yes             | Change name, date of birth, locale, currency, time zone and the marketing and notification choices. Email, phone number, status and id cannot be changed.                                                  |
| `DELETE /customers/me`                | yes             | Delete the customer (a soft delete) and sign out.                                                                                                                                                          |

To try it over HTTPS: `yarn certs:dev`, then start the API (`TLS_KEY_PATH` and `TLS_CERT_PATH` in `.env`) and call `https://localhost:3000` with `curl -k -c jar.txt -b jar.txt`. The Swagger page at `/docs` lists these endpoints with their cookie.

## Orders

Any signed-in user can place an order and read their own.

| Method and path   | What it does                                                                                               |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| `POST /orders`    | Saves the order as `PENDING` with an `ORDER_CREATED` outbox event, in one transaction, and returns its id. |
| `GET /orders`     | Your orders, newest first (`limit`, `offset`).                                                             |
| `GET /orders/:id` | The order, its items and status. Another user's order is a 404.                                            |

`POST /orders` takes `{ "items": [{ "productId": "30000000000000", "quantity": 2 }] }` and needs an `Idempotency-Key` header. Repeating a key with the same items returns the first order; with different items it is a 409 (`6002`). Prices come from the inventory item (`unitPrice`, minor currency units); an item without one is a 409 (`7006`). The available stock is checked, and an order it cannot cover is a 409 (`7001`), but nothing is reserved: units are held when payment starts. All items in an order must be in the same currency (`6004` otherwise). Inventory items, orders and payments each point to a row of the `currencies` table (`currency_id`); responses show its ISO `currency` code, and amounts are in its minor unit. The client never sends a currency: the server uses INR, the one supported currency.

### Payments

The provider is picked by `PAYMENT_PROVIDER` (an `INTEGRATION_PROVIDER` value, `STRIPE` today). `PaymentAdapter` (`src/payments/interfaces`) is the only way the system talks to it, and `createPaymentAdapter` builds the right one; a new provider is a new adapter and a new `case`. Its settings are in the `integrations` table, its secrets in the environment (`STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_WEBHOOK_SECRET`).

- `POST /payments` with `{ "orderId": "..." }` starts paying for one of your orders. It holds no stock: it records the payment (`expiresAt` is a 24-hour payment window, not a stock hold), asks the provider for a payment and returns `clientSecret`, `publishableKey` and `expiresAt` for the in-app card form. The stock is held when the customer presses the final Pay button, by `POST /orders/:orderId/attempt-payment` (see the workflow section). Starting again returns the same payment while it can be paid; an order that was cancelled meanwhile is `8003`, a passed window `8005`. The idempotency key sent to the provider is derived from the order, so a repeat never charges twice. The customer at the provider is made on a user's first payment and stored; if it was deleted at the provider, the stored link is dropped, a new customer is made and the call repeats once (the user is onboarded again, and saved cards start empty). If the provider is down the payment stays (`8006`) and starting again retries it.
- `POST /payments` also returns `customerSessionSecret`, which lets the card form offer "save this card". Every user has one customer at the provider (`integration_user_mappings`, made the first time it is needed, with a fixed idempotency key so a race makes one), and each payment is attached to it.
- `GET /payments` lists your payments, newest first (`limit`, `offset`; `total` counts all of them).
- `GET /payments/methods` lists your saved cards: `id`, `brand`, `last4`, `expiryMonth`, `expiryYear`. Never a card number; empty until you have paid once. A saved card is paid with by its `id`.
- `GET /payments/order/:orderId` shows the payment of one of your orders and its status (no secret).
- **Live updates (WebSocket).** `ws(s)://<api>/ws` pushes an order's status and its payment's status to the browser the moment either changes, so no page polls. It is opened with the session cookie like any request (no cookie or a bad one: `401` on the upgrade). The browser sends `{ "action": "watch", "orderId": "..." }` (at most 20 orders per connection) and gets `{ "type": "ORDER_UPDATE", "orderId", "orderStatus", "paymentStatus" }` straight away and after every change, or `{ "type": "ERROR", "code": 6001 }` if the order is not theirs. The two statuses are separate facts: a payment can fail and the order be cancelled a moment later. Whatever changes an order or payment calls `OrderUpdatesFeed.publish(orderId)` only after its transaction committed (the webhook, the payment worker, the workflow), and the gateway then reads the current state and sends it. The feed lives in this process: with several API instances the change must be relayed between them (Valkey pub/sub). The server pings every 30 s and drops dead connections; a reconnecting browser gets the current state first, so nothing is missed.
- `POST /payments/webhooks/stripe` is called by Stripe, is public, and proves itself with the signature (checked against the raw body, `rawBody: true` in `main.ts`); a bad one is `8007`. It only records what happened, in one transaction with an outbox event, and never touches stock or the order: `payment_intent.succeeded` (`PAYMENT_SUCCEEDED`), `payment_intent.payment_failed` (`PAYMENT_FAILED`), `payment_intent.requires_action` (`PAYMENT_ACTION_REQUIRED`, the bank step started), `payment_intent.canceled` (ends the payment as `EXPIRED`, quietly, because only the system cancels) and `charge.refunded` (`PAYMENT_REFUNDED`). A repeated notification finds the payment already moved and writes nothing. The workflow decides what each means for the order.
- `PaymentMessageHandler` (consumer `PAYMENT_WORKER`, queue `payment`) does what the workflow asks of the provider: `PAYMENT_CANCEL_REQUESTED` drops an unpaid payment (a failure is only logged, since it may just have been paid), `PAYMENT_REFUND_REQUESTED` refunds with a fixed key (`refund-payment-<id>`), marks the payment `REFUNDED` and writes `PAYMENT_REFUNDED`. A refund the provider refuses throws, so the queue delivers it again and, after 5 tries, sets it aside in the dead-letter queue.
- Stripe accounts in India require a `description` on every payment (sent: `OrderFlow order <id>`) and, for cards issued outside India, the customer's name and address. The in-app card form must collect the billing name and address (Stripe's Payment Element can); without them Stripe fails the payment with an "Indian regulations, export transactions" message and the webhook cancels the order. Cards in India also need 3D Secure, so a test payment ends in a redirect: complete it in the browser.
- Locally, forward Stripe's events with `stripe listen --events payment_intent.succeeded,payment_intent.payment_failed,payment_intent.canceled,payment_intent.requires_action,charge.refunded --forward-to https://localhost:3000/payments/webhooks/stripe --skip-verify` and put the `whsec_` it prints in `STRIPE_WEBHOOK_SECRET`.

## A friendly HTTPS address: `https://orderflow`

The API serves HTTPS on `localhost:3000`. To use `https://orderflow/docs` (port 443, no port number) instead:

1. Make the name point at this machine, once (needs `sudo`):

   ```bash
   echo '127.0.0.1 orderflow orderflow.test' | sudo tee -a /etc/hosts
   ```

2. Create the certificate (it names `orderflow`, `orderflow.test` and `localhost`) and restart the API so it loads it:

   ```bash
   yarn certs:dev
   ```

3. Start the proxy. It reuses the API image, so build that once first (`docker compose build api`):

   ```bash
   docker compose --profile proxy up -d proxy
   ```

`https://orderflow/docs` now reaches the API through a small proxy (`scripts/dev-proxy.mjs`) that checks the API's certificate against the dev certificate. The browser warns about the self-signed certificate once. The session cookies work on this address like on any other. Stop the proxy with `docker compose --profile proxy stop proxy`.

## Logging, tracing and metrics

- **Logs:** structured JSON through Pino (`nestjs-pino`). Every log line for a request carries `trace_id` and `span_id`, added by the OpenTelemetry Pino instrumentation. Authorization and cookie headers are redacted, and `/health` calls are not logged. Set the level with `LOG_LEVEL` (default `info`; use `debug` locally to also log every database operation, with its duration and ids but never row values).
- **Trace ids in errors:** every error body includes the `traceId` of the failed request. Paste it into the logs (`grep <traceId>`) to see everything that happened for that request.
- **Traces and logs:** OpenTelemetry instruments HTTP, Express, NestJS, MySQL and the cache client. Spans always exist locally. If `OTEL_EXPORTER_OTLP_ENDPOINT` is set, traces and log records (with their trace ids) are sent over OTLP/HTTP to the ADOT collector, which forwards traces to X-Ray and logs to CloudWatch Logs. Trace ids use the X-Ray format (a timestamp prefix), and both W3C and X-Ray propagation headers are understood.
- **Metrics:** Prometheus format at `http://<METRICS_HOST>:<METRICS_PORT>/metrics` (default `127.0.0.1:9464`), for example `http_server_request_duration` (request count, latency histogram, by method and status).
- **Bootstrap order:** `src/telemetry/bootstrap.ts` is imported first in `main.ts` so the instrumentations can patch libraries before they load. Keep it first.

## Configuration

Copy `.env.example` to `.env`. The `yarn start:api` scripts load it. The environment is validated once at startup (`src/config`), and every problem is reported together.

| Variable                                                      | Default                  | Meaning                                                                                                                                                   |
| ------------------------------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_ISSUER` | required                 | From `terraform output`                                                                                                                                   |
| `COGNITO_ENDPOINT`                                            | unset                    | Floci URL; leave unset on AWS                                                                                                                             |
| `COGNITO_AUTO_CONFIRM`                                        | `false`                  | `true` skips the emailed code and confirms new customers at once (a welcome email is still sent). Never true on AWS                                       |
| `VERIFICATION_PEPPER`                                         | required, 16+ characters | Secret mixed into the stored hash of one-time codes. Use a long random value and keep it out of Git                                                       |
| `AWS_REGION`                                                  | `us-east-1`              | Region of the user pool                                                                                                                                   |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`          | `true`, `strict`, unset  | Session cookie attributes                                                                                                                                 |
| `TLS_KEY_PATH`, `TLS_CERT_PATH`                               | unset                    | Serve HTTPS when both are set (`yarn certs:dev`)                                                                                                          |
| `PORT`                                                        | `3000`                   | HTTP port                                                                                                                                                 |
| `SHUTDOWN_TIMEOUT_MS`                                         | `25000`                  | Hard limit for draining after SIGTERM/SIGINT                                                                                                              |
| `SHUTDOWN_DRAIN_DELAY_MS`                                     | `0`                      | After shutdown starts, keep serving this long while `/health/ready` reports not-ready, so load balancers drain first. Keep it below `SHUTDOWN_TIMEOUT_MS` |
| `LOG_LEVEL`                                                   | `info`                   | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`                                                                                            |
| `OTEL_SERVICE_NAME`                                           | `orderflow-api`          | Service name on traces and metrics                                                                                                                        |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                                 | none                     | Optional OTLP/HTTP endpoint (the ADOT collector) for traces and logs                                                                                      |
| `METRICS_HOST`, `METRICS_PORT`                                | `127.0.0.1`, `9464`      | Where `/metrics` listens                                                                                                                                  |
| `DB_HOST`, `DB_PORT`                                          | required                 | MySQL address (`terraform output db_host`, `db_port`)                                                                                                     |
| `DB_USER`, `DB_PASSWORD`                                      | required                 | The **CRUD** database user (read and write data, no schema changes)                                                                                       |
| `DB_NAME`                                                     | required                 | Database name                                                                                                                                             |
| `DB_POOL_SIZE`                                                | `10`                     | Connection pool size                                                                                                                                      |
| `CACHE_DRIVER`                                                | `REDIS_PROTOCOL`         | Which client implementation the code uses. We run Valkey, which `REDIS_PROTOCOL` supports; the code itself is not Valkey-specific                         |
| `CACHE_HOST`, `CACHE_PORT`                                    | required                 | Valkey address (`terraform output cache_host`, `cache_port`)                                                                                              |
| `CACHE_PASSWORD`                                              | none                     | Optional cache password                                                                                                                                   |

The app code only knows these variables, not whether the services are on Floci or AWS, .

## Graceful shutdown

On SIGTERM or SIGINT readiness flips to not-ready at once. After the optional drain delay the API stops accepting connections, lets in-flight requests finish, closes the MySQL pool and the Valkey connection, and only then flushes the buffered traces and logs to the collector and exits with code 0. Flushing last means the shutdown's own spans and log lines are sent too. If any step takes longer than `SHUTDOWN_TIMEOUT_MS` it exits with code 1. SIGKILL cannot be handled.

## Tests

- **Unit tests** sit next to the code (`*.spec.ts`).
- **e2e tests** (`apps/api/test/app.e2e.spec.ts`, Supertest) boot the real `AppModule`, with the database and cache replaced by fakes (`test/support/create-test-app.ts`), so they need no infrastructure. They cover health and readiness (including shutdown), the error shape, validation, BIGINT serialization, Swagger and the trace id header. A test-only controller (`test/support/test.controller.ts`) exercises validation and error paths.
- **Customer tests:** `customers.e2e.spec.ts` checks the HTTP behaviour (cookies, who may call what, validation) with the identity provider mocked. `customer-lifecycle.integration.spec.ts` runs the whole lifecycle against the real Floci Cognito and MySQL (`yarn test:integration`).
- Run the unit and e2e tests with `yarn test`. They are what CI runs. The MySQL integration tests are separate (see `datastore/README.md`).

## Layout

Feature modules live in `src/<module>/` (controller, service, `dto/`, `enums/`, `interfaces/`). `src/config/` validates the environment, `src/datastore/` creates the MySQL and Valkey connections from `@datastore` (modules that need them import `DatastoreModule`), and `src/common/` holds code specific to this app. Code every app needs (BigInt handling, `DomainError`, the exception filter, graceful shutdown, logging and telemetry setup) lives in [`utility/`](../../utility/README.md). See `.claude/CODE_STANDARDS.md`.

### Reserve-first order workflow

Stock is not held while a customer fills in payment details. The final Pay button first calls `POST /orders/:orderId/attempt-payment` (`WorkflowService`): it holds every item of the order in one transaction with a guarded `UPDATE ... WHERE available >= n` (`InventoryReservationService`, all or nothing, items in product order). A success means the hold stands (`STOCK_HOLD_SECONDS`, default 60, recorded as `holdExpiresAt`) and the browser may go on to the payment provider. `409` (`INVENTORY_INSUFFICIENT_STOCK`) means the stock is gone: the order is cancelled with reason `OUT_OF_STOCK` and nothing must be charged. Repeating the call is safe.

The `workflows` table holds one row per kind and resource (`ORDER_PAYMENT` for an order). `state` is validated by the per-kind enum (`ORDER_PAYMENT_STATE`: `READY`, `RESERVED`, `CONFIRMING`, `CONFIRMED`, `CANCELLED`, `REFUND_PENDING`, `REFUNDED`); `context` (JSON) is merged, never replaced; every transition is a guarded update on the current state, so repeated or out-of-order events do nothing twice. `OrderPaymentWorkflow` is the orchestrator and implements `Workflow`; `WorkflowFactory` finds the workflow that claims an event. It joins the results that arrive on the `workflow` queue:

- `PAYMENT_SUCCEEDED` while `RESERVED`: `CONFIRMING` and an `INVENTORY_COMMIT_REQUESTED` event; the inventory consumer sells the units and reports `INVENTORY_COMMITTED`; the workflow then confirms the order (`ORDER_CONFIRMED`).
- `PAYMENT_FAILED` / `PAYMENT_EXPIRED`: `CANCELLED`, the order is cancelled, and `INVENTORY_RELEASE_REQUESTED` gives the units back.
- `PAYMENT_SUCCEEDED` after `CANCELLED`: `REFUND_PENDING` (the refund itself is the payments module's job).

**Cancelling the payment.** When the workflow cancels an order, `PAYMENT_CANCEL_REQUESTED` makes the payment worker cancel the payment at the provider and, once the provider has done so, record it as `EXPIRED` (shown as Cancelled) at once, with no wait for the provider's notification. A payment that was just paid is not cancelled; the late-success path refunds it.

**The hold.** `STOCK_HOLD_SECONDS` (60) starts when Pay is pressed; `attempt-payment` writes a `STOCK_HOLD_CHECK` event whose message the queue holds back until the deadline (`EVENT_DELAYS`, at most 900 s). When it fires on a workflow still `RESERVED` and past its `holdExpiresAt`, the workflow cancels the order (`HOLD_EXPIRED`), releases the stock and asks for the payment to be dropped (`PAYMENT_CANCEL_REQUESTED`). When the bank step starts (`PAYMENT_ACTION_REQUIRED`) the hold is stretched once, to `STOCK_HOLD_MAX_SECONDS` (180) counted from the first hold, and a new check is scheduled; the older check then finds the deadline not reached and does nothing.

**Late success.** If the payment succeeds after the hold ran out, the workflow takes the units again if they are still on the shelf (`tryReserve`, all or nothing) and confirms the order. If they are gone, or the order was cancelled for another reason, it moves to `REFUND_PENDING` and asks for a refund; `PAYMENT_REFUNDED` ends it as `REFUNDED`.

### Notifications and the outbox

Order, payment and user changes write an event to `outbox_events` in the same transaction as the change. Two modules move it on:

- **`OutboxModule`** (`src/outbox`): `OutboxPublisher` reads pending events every `OUTBOX_POLL_INTERVAL_SECONDS` (1; 0 turns the publisher and every consumer off), oldest first, and puts a message on each queue listed for the event in `EVENT_ROUTES` (an enum-keyed table; a new event type does not compile until it has a route). The message is only a pointer (`eventId`, `type`, `resourceType`, `resourceId`), never the payload, so a one-time code never sits in a queue or a dead-letter queue. `published_at` means "put on the queues"; `attempts` counts failed sends (limit 5).
- **`MessagingModule`** (`src/messaging`): `MessageBroker` is the adapter (`SqsMessageBroker` for SQS or Floci, `InMemoryMessageBroker` for tests), chosen by `MESSAGE_BROKER` (`SQS` default, `MEMORY`) through `createMessageBroker`. Settings: `SQS_ENDPOINT` (Floci only), `SQS_QUEUE_PREFIX` (default `orderflow-`). `MessageConsumer` runs every handler registered with `register(handler)`: it long-polls the handler's `QUEUE`, loads the outbox row, and in one transaction writes `processed_messages(consumer, event_id)` and runs `handler.handle`; it acknowledges only after the commit. A failed handler leaves the message to be delivered again and, after 5 receives, SQS moves it to the dead-letter queue. A repeat is recognised by the `processed_messages` row. On shutdown it stops reading and waits for the messages being handled.

`NotificationMessageHandler` (`src/notifications`) is the consumer of the `notification` queue (`CONSUMER.NOTIFICATION_WORKER`): it calls `NotificationsService`, writes `outbox_event_logs` outside the transaction, throws if a channel failed, and removes used payload keys. Without an email account it is not registered, so messages wait on the queue.

**Design.** The service turns an event into one channel-neutral `Notification` (the event type, the recipient, the order with raw amounts and dates, links) and gives it to every `NotificationChannel`. A channel is an adapter that decides how to say it and whether to: `EmailChannel` today (wording and layout come from a row of `notification_templates`). A websocket or mobile push is a new class implementing `NotificationChannel`, provided in `NotificationsModule` and added to the `NOTIFICATION_CHANNELS` list; nothing else changes. Whether a customer allows a channel is data the service passes (`recipient.allows`); the channel applies it.

**Event log.** Every try to handle an event is written to `outbox_event_logs` (the publisher, after the handling, never in a request): the event, the `channel` (`EMAIL`, or empty when nothing was to be sent), `status` (`SENT`, `SKIPPED`, `FAILED`), the `attempt` number, a `detail` (the skip reason, or the error with addresses hidden), and how long it took in `duration_ms`. So "what happened to event 123?" is `SELECT * FROM outbox_event_logs WHERE outbox_event_id = 123`. Rows are archived, never deleted. The log also stops a repeat: a retry skips a channel that already sent that event.

An event is marked handled (`published_at`) only when no channel failed. A failure adds to `outbox_events.attempts`, is tried again next round, and after 5 stays in the table for a person to look at (`FAILED` rows in the log say why).

| Event                                            | Notification                                                                                                                                  |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `ORDER_CREATED`                                  | We received your order, with a **Pay now** link                                                                                               |
| `PAYMENT_INITIATED`                              | Your order is waiting for payment, with a **Complete payment** link                                                                           |
| `ORDER_CONFIRMED`                                | Payment received, order confirmed                                                                                                             |
| `ORDER_CANCELLED`                                | The order was cancelled, and why: the payment did not go through, the time to pay ran out, an item sold out, or the hold on the items ran out |
| `PAYMENT_REFUNDED`                               | The money went back                                                                                                                           |
| `USER_REGISTERED`, `USER_VERIFICATION_REQUESTED` | A 6 digit code to confirm the email (the second is a resend)                                                                                  |
| `USER_CONFIRMED`                                 | Welcome: the account is confirmed                                                                                                             |

`PAYMENT_SUCCEEDED`, `PAYMENT_FAILED`, `PAYMENT_EXPIRED` and the inventory events send nothing (logged as `SKIPPED` / `NO_NOTIFICATION`), because the notification of the event that explains them already covers them. A customer who turned off `notify_by_email`, or an identity with no email address, gets no email (`SKIPPED` / `OPTED_OUT`, `NO_ADDRESS`).

**Handlers.** `NotificationHandlerFactory` finds the handler for an event type: `OrderNotificationHandler` for the order and payment events, `AccountNotificationHandler` for the user events. A handler knows its events, builds the `Notification` (an order one or an account one) and says which payload keys must be removed once the event is handled. A new group of events (shipping, invoices) is a new handler added to `NOTIFICATION_HANDLERS`; two handlers claiming one event stops the app at startup.

**Templates** live in the table `notification_templates`, not in files. The service looks one up by event type and channel (`getForEvent`); `ORDER_CANCELLED` has one row per `cancel_reason` (`PAYMENT_FAILED`, `PAYMENT_EXPIRED`), so the wording follows why the order was cancelled. A row holds EJS `subject`, `heading`, `preheader` and `body`; rows with no `event_type` are shared parts (`_header`, `_footer`, `_paragraph`, `_order`, `_button`) that bodies include. To change wording, add a changelog or edit the row; a new channel gets its own rows with its own `channel`. Email bodies use a table layout and inline styles only (no `<style>`, flex, grid or variables), so they look the same in Gmail, Outlook and phone clients, and every value is HTML-escaped. Each has a plain text twin. An event with no template is logged as skipped (`NO_TEMPLATE`). Sending uses a Gmail account with an **app password** (Google account, 2-Step Verification on, then App passwords): set `EMAIL_USER` and `EMAIL_APP_PASSWORD` in `.env`, and optionally `EMAIL_FROM_NAME` (OrderFlow) and `WEB_BASE_URL` (http://localhost:4200, for the links). The first start after setting them emails any events that were waiting.
