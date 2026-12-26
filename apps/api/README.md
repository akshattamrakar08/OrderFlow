# API (`apps/api`)

NestJS REST API. Today it exposes one test endpoint, `GET /health`, which returns `{"status":"OK"}`.

## Prerequisites

- Node.js 24 (`.nvmrc` pins it)
- Yarn 4 (via Corepack: `corepack enable`)

## Start

From the repository root:

```bash
yarn install
yarn start:api:dev    # watch mode
```

Check it:

```bash
curl http://localhost:3000/health
```

Run a production build instead:

```bash
yarn build
node dist/apps/api/src/main.js
```

## Configuration

Copy `.env.example` to `.env`. The API reads these variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `SHUTDOWN_TIMEOUT_MS` | `25000` | Hard limit for draining after SIGTERM/SIGINT |

The API does not load `.env` by itself. Pass it to Node:

```bash
node --env-file=.env dist/apps/api/src/main.js
```

or export the variables in your shell before `yarn start:api:dev`.

## Graceful shutdown

On SIGTERM or SIGINT the API stops accepting connections, lets in-flight requests finish, then exits (exit code 143 for SIGTERM is expected). If draining exceeds `SHUTDOWN_TIMEOUT_MS` it exits with code 1. SIGKILL cannot be handled.

## Layout

Feature modules live in `src/<module>/` (controller, service, `dto/`, `enums/`, `interfaces/`). App-wide shared code is in `src/common/`. See `.claude/CODE_STANDARDS.md`.
