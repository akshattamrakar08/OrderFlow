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
- **Errors:** one shape for every failure, on REST and on GraphQL: `{ code, status, message, details?, traceId? }`. REST sends it as the response body; GraphQL sends it as `errors[n].extensions`. `code` is a stable four-digit error number (for example `1003` for not found) that clients use to choose their text; `message` is the translated text for that code; `details` lists one `{ field?, message }` per problem, such as each invalid field (code `1009`). Services throw `DomainError` with an `ERROR_CODE`, mapped to an HTTP status and a log level in two tables. Unexpected errors return a generic `1001` and are logged, never leaked.
- **Language:** messages are in English (US), the only supported language. The `x-lang` and `Accept-Language` headers are read; anything else answers in `en-US`.
- **Trace id:** every response, success or error, REST or GraphQL, has an `x-trace-id` header. Quote it when reporting a problem: the same id is in the error body and in every log line (`trace_id`).
- **BIGINT values:** use `@BigIntString()` on DTO fields for ids and amounts. They are numbers inside the app and strings on the wire; invalid, negative, non-canonical or unsafe values are rejected. Responses are serialized through the global `ClassSerializerInterceptor`, so return DTO class instances.

## Users, customers and sign-in

The `users` module owns Cognito (Floci locally): registration, confirmation, sign-in, sessions and deleting an identity, for any kind of user. The customers module asks it to register or delete a user and adds only the customer details. A new kind of user is a new module that does the same. The API sets the session as `HttpOnly`, `Secure`, `SameSite=Strict` cookies and never returns a token. One middleware (`src/access`) checks every request against the table in `access-rules.constant.ts`: public routes need nothing, `/customers/me` needs a customer, and any route not in the table needs a signed-in user of any kind. `/customers/me` is always the signed-in customer, so there is no customer id in any URL.

| Method and path           | Needs a session | What it does                                                                                                                                              |
| ------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST /customers`         | no              | Register with an email or a phone number, a password and a name. Details such as locale, currency, time zone and notification choices are optional.       |
| `POST /customers/confirm` | no              | Confirm a registration with the code that was sent (not needed locally, see `COGNITO_AUTO_CONFIRM`).                                                      |
| `POST /auth/login`        | no              | Sign in with an email or phone number and a password. Sets the `orderflow_access` and `orderflow_refresh` cookies.                                        |
| `POST /auth/refresh`      | refresh cookie  | New access cookie.                                                                                                                                        |
| `POST /auth/logout`       | no              | Sign out everywhere and clear both cookies.                                                                                                               |
| `GET /customers/me`       | yes             | The signed-in customer.                                                                                                                                   |
| `PATCH /customers/me`     | yes             | Change name, date of birth, locale, currency, time zone and the marketing and notification choices. Email, phone number, status and id cannot be changed. |
| `DELETE /customers/me`    | yes             | Delete the customer (a soft delete) and sign out.                                                                                                         |

To try it over HTTPS: `yarn certs:dev`, then start the API (`TLS_KEY_PATH` and `TLS_CERT_PATH` in `.env`) and call `https://localhost:3000` with `curl -k -c jar.txt -b jar.txt`. The Swagger page at `/docs` lists these endpoints with their cookie.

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

## GraphQL

Served at `POST /graphql`. REST and GraphQL are chosen per operation, never both for the same one: REST for commands and simple fixed-shape calls, GraphQL for read-heavy queries where clients choose fields. The only operation today is `apiInfo { name version }`, a placeholder that proves the wiring.

**Persisted operations.** In production the server accepts only operations listed in `src/graphql/persisted-queries.manifest.json`. A client sends the hash instead of the query text:

```json
{
  "operationName": "ApiInfo",
  "extensions": { "persistedQuery": { "version": 1, "sha256Hash": "<hash>" } }
}
```

Unknown hashes and raw queries get HTTP 400, and any query text sent alongside a hash is ignored. Persisted operations are accepted over POST only. Introspection and the landing page are off.

For local development set `GRAPHQL_ALLOW_ARBITRARY_QUERIES=true` (the default in `.env.example`) to allow raw queries, introspection and the landing page at `/graphql`.

**Adding an operation:**

1. Put the query in `src/graphql/operations/<name>.graphql` (one operation per file).
2. Run `yarn graphql:manifest` and commit the updated manifest. A unit test fails if the manifest is stale.
3. Give clients the new hash (the SHA-256 of the trimmed query text, as listed in the manifest).

Operations deeper than `GRAPHQL_MAX_DEPTH` (default 8) are rejected. Use the `BigInt` scalar for BIGINT fields (a string on the wire, a number in the app). Errors: business errors (`DomainError`) keep their message and carry their `ERROR_CODE`; unexpected errors are masked as "Internal server error".

## Logging, tracing and metrics

- **Logs:** structured JSON through Pino (`nestjs-pino`). Every log line for a request carries `trace_id` and `span_id`, added by the OpenTelemetry Pino instrumentation. Authorization and cookie headers are redacted, and `/health` calls are not logged. Set the level with `LOG_LEVEL` (default `info`; use `debug` locally to also log every database operation, with its duration and ids but never row values).
- **Trace ids in errors:** every REST error body and GraphQL error (`extensions.traceId`) includes the `traceId` of the failed request. Paste it into the logs (`grep <traceId>`) to see everything that happened for that request.
- **Traces and logs:** OpenTelemetry instruments HTTP, Express, NestJS, GraphQL, MySQL and the cache client. Spans always exist locally. If `OTEL_EXPORTER_OTLP_ENDPOINT` is set, traces and log records (with their trace ids) are sent over OTLP/HTTP to the ADOT collector, which forwards traces to X-Ray and logs to CloudWatch Logs. Trace ids use the X-Ray format (a timestamp prefix), and both W3C and X-Ray propagation headers are understood.
- **Metrics:** Prometheus format at `http://<METRICS_HOST>:<METRICS_PORT>/metrics` (default `127.0.0.1:9464`), for example `http_server_request_duration` (request count, latency histogram, by method and status).
- **Bootstrap order:** `src/telemetry/bootstrap.ts` is imported first in `main.ts` so the instrumentations can patch libraries before they load. Keep it first.

## Configuration

Copy `.env.example` to `.env`. The `yarn start:api` scripts load it. The environment is validated once at startup (`src/config`), and every problem is reported together.

| Variable                                                      | Default                 | Meaning                                                                                                                                                   |
| ------------------------------------------------------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `COGNITO_USER_POOL_ID`, `COGNITO_CLIENT_ID`, `COGNITO_ISSUER` | required                | From `terraform output`                                                                                                                                   |
| `COGNITO_ENDPOINT`                                            | unset                   | Floci URL; leave unset on AWS                                                                                                                             |
| `COGNITO_AUTO_CONFIRM`                                        | `false`                 | Confirm new customers at once. Local only: Floci sends no email or SMS                                                                                    |
| `AWS_REGION`                                                  | `us-east-1`             | Region of the user pool                                                                                                                                   |
| `COOKIE_SECURE`, `COOKIE_SAME_SITE`, `COOKIE_DOMAIN`          | `true`, `strict`, unset | Session cookie attributes                                                                                                                                 |
| `TLS_KEY_PATH`, `TLS_CERT_PATH`                               | unset                   | Serve HTTPS when both are set (`yarn certs:dev`)                                                                                                          |
| `PORT`                                                        | `3000`                  | HTTP port                                                                                                                                                 |
| `SHUTDOWN_TIMEOUT_MS`                                         | `25000`                 | Hard limit for draining after SIGTERM/SIGINT                                                                                                              |
| `SHUTDOWN_DRAIN_DELAY_MS`                                     | `0`                     | After shutdown starts, keep serving this long while `/health/ready` reports not-ready, so load balancers drain first. Keep it below `SHUTDOWN_TIMEOUT_MS` |
| `LOG_LEVEL`                                                   | `info`                  | `fatal`, `error`, `warn`, `info`, `debug`, `trace` or `silent`                                                                                            |
| `OTEL_SERVICE_NAME`                                           | `orderflow-api`         | Service name on traces and metrics                                                                                                                        |
| `OTEL_EXPORTER_OTLP_ENDPOINT`                                 | none                    | Optional OTLP/HTTP endpoint (the ADOT collector) for traces and logs                                                                                      |
| `METRICS_HOST`, `METRICS_PORT`                                | `127.0.0.1`, `9464`     | Where `/metrics` listens                                                                                                                                  |
| `GRAPHQL_ALLOW_ARBITRARY_QUERIES`                             | `false`                 | `true` allows raw queries, introspection and the landing page (local development only)                                                                    |
| `GRAPHQL_MAX_DEPTH`                                           | `8`                     | Maximum GraphQL operation depth                                                                                                                           |
| `DB_HOST`, `DB_PORT`                                          | required                | MySQL address (`terraform output db_host`, `db_port`)                                                                                                     |
| `DB_USER`, `DB_PASSWORD`                                      | required                | The **CRUD** database user (read and write data, no schema changes)                                                                                       |
| `DB_NAME`                                                     | required                | Database name                                                                                                                                             |
| `DB_POOL_SIZE`                                                | `10`                    | Connection pool size                                                                                                                                      |
| `CACHE_DRIVER`                                                | `REDIS_PROTOCOL`        | Which client implementation the code uses. We run Valkey, which `REDIS_PROTOCOL` supports; the code itself is not Valkey-specific                         |
| `CACHE_HOST`, `CACHE_PORT`                                    | required                | Valkey address (`terraform output cache_host`, `cache_port`)                                                                                              |
| `CACHE_PASSWORD`                                              | none                    | Optional cache password                                                                                                                                   |

The app code only knows these variables, not whether the services are on Floci or AWS, .

## Graceful shutdown

On SIGTERM or SIGINT readiness flips to not-ready at once. After the optional drain delay the API stops accepting connections, lets in-flight requests finish, closes the MySQL pool and the Valkey connection, and only then flushes the buffered traces and logs to the collector and exits with code 0. Flushing last means the shutdown's own spans and log lines are sent too. If any step takes longer than `SHUTDOWN_TIMEOUT_MS` it exits with code 1. SIGKILL cannot be handled.

## Tests

- **Unit tests** sit next to the code (`*.spec.ts`).
- **e2e tests** (`apps/api/test/app.e2e.spec.ts`, Supertest) boot the real `AppModule`, with the database and cache replaced by fakes (`test/support/create-test-app.ts`), so they need no infrastructure. They cover health and readiness (including shutdown), the error shape, validation, BIGINT serialization, Swagger, and GraphQL in both production (persisted only) and local mode. A test-only controller (`test/support/test.controller.ts`) exercises validation and error paths.
- **Customer tests:** `customers.e2e.spec.ts` checks the HTTP behaviour (cookies, who may call what, validation) with the identity provider mocked. `customer-lifecycle.integration.spec.ts` runs the whole lifecycle against the real Floci Cognito and MySQL (`yarn test:integration`).
- Run the unit and e2e tests with `yarn test`. They are what CI runs. The MySQL integration tests are separate (see `datastore/README.md`).

## Layout

Feature modules live in `src/<module>/` (controller, service, `dto/`, `enums/`, `interfaces/`). `src/config/` validates the environment, `src/datastore/` creates the MySQL and Valkey connections from `@datastore` (modules that need them import `DatastoreModule`), and `src/common/` holds code specific to this app. Code every app needs (BigInt handling, `DomainError`, the exception filter, graceful shutdown, logging and telemetry setup) lives in [`utility/`](../../utility/README.md). See `.claude/CODE_STANDARDS.md`.
