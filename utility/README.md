# Utility

Code that every app uses. It is a sibling of `datastore/` and has no business logic and no database access. Apps import it by concern, as `@utility/<concern>`:

```ts
import { BigIntString, BigIntScalar } from '@utility/bigint';
import { DomainError, ERROR_CODE } from '@utility/errors';
```

| Concern              | What it gives you                                                                                                                                                                                                                                                                                      |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@utility/bigint`    | `@BigIntString()` for DTOs. BIGINT values are numbers inside the app and strings on the wire. Also `parseBigIntString` and `isBigIntNumber`.                                                                                                                                                           |
| `@utility/errors`    | `SystemError` (the one error shape) and `toSystemError`, `DomainError`, the `ERROR_CODE` enum (every error in the system, each with a unique four-digit number), `ERROR_HTTP_STATUS`, `ERROR_LOG_LEVEL` and `validationExceptionFactory`. Services throw `DomainError`.                                |
| `@utility/response`  | The standard write responses: `added(id)` gives `{ id, status: true }`, `updated()` and `deleted()` give `{ status: true }`.                                                                                                                                                                           |
| `@utility/i18n`      | `AppI18nModule` (language from `x-lang` or `Accept-Language`, fallback `en-US`), `EN_US_ERROR_MESSAGES` (one message per error code) and `localizeError`.                                                                                                                                              |
| `@utility/http`      | `AllExceptionsFilter` (sends the `SystemError` as the REST body, never leaking internals), `traceIdMiddleware` (the `x-trace-id` header on every response), `HTTP_HEADER` and `SystemErrorDto` for Swagger.                                                                                            |
| `@utility/shutdown`  | `setupGracefulShutdown(app, { timeoutMs, afterClose })`: on SIGTERM/SIGINT it closes the app (drains requests, runs the destroy and shutdown hooks), then runs `afterClose` (flush telemetry), then exits 0. A hard timeout exits 1. It owns the signals, so do not also call `enableShutdownHooks()`. |
| `@utility/logging`   | `LOG_LEVEL` and `buildPinoHttpOptions(...)`: JSON logs with secrets redacted.                                                                                                                                                                                                                          |
| `@utility/telemetry` | `startTelemetry(options)` and `shutdownTelemetry()` (sends what is still buffered, then stops; pass it as `afterClose`): OpenTelemetry traces and logs (OTLP to the ADOT collector, X-Ray trace ids) and Prometheus metrics.                                                                           |

## Rules

- **Generic only.** If it knows about orders, a specific app, or the app's config, it belongs in that app. Things here take plain options and read no environment variables.
- **No dependency on `apps/` or `datastore/`.** ESLint fails the build if `utility/` imports either.
- **One concern per folder, with an `index.ts`.** Import `@utility/<concern>`, never a file inside it. Importing one concern does not load the others (a worker that only needs `errors` does not load the HTTP code).
- **Add here when a second app needs it.** Start in the app; move it here, don't copy it.
- Tests sit next to the code (`*.spec.ts`) and run with `yarn test`.

## Adding a concern

1. Create `utility/<concern>/` with its code and an `index.ts` that exports the public API.
2. The `@utility/*` alias already resolves it (`tsconfig.json`, Jest and the Nest build all use it).
3. Document it in the table above.

## Using it from an app

`apps/api` shows the wiring: `src/telemetry/bootstrap.ts` calls `startTelemetry(...)` first, `main.ts` calls `setupGracefulShutdown(...)` with `afterClose: shutdownTelemetry`, `app.module.ts` registers `AllExceptionsFilter`, and the logging module builds its Pino options with `buildPinoHttpOptions`.
