# API (`apps/api`)

NestJS REST API. It connects to MySQL and Valkey (the cache) at startup and exposes two health endpoints:

| Endpoint | Meaning |
| --- | --- |
| `GET /health` | Liveness: the process is up. Returns `{"status":"OK"}`. |
| `GET /health/ready` | Readiness: MySQL and Valkey answer. Returns `{"status":"OK","database":"UP","cache":"UP"}`, or HTTP 503 with the failing dependency marked `DOWN`. |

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
curl http://localhost:3000/health
curl http://localhost:3000/health/ready
```

The API fails to start, with a clear message, if the environment is invalid or MySQL or Valkey cannot be reached.

Run a production build instead:

```bash
yarn build
node --env-file=.env dist/apps/api/src/main.js
```

## Configuration

Copy `.env.example` to `.env`. The `yarn start:api` scripts load it. The environment is validated once at startup (`src/config`), and every problem is reported together.

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port |
| `SHUTDOWN_TIMEOUT_MS` | `25000` | Hard limit for draining after SIGTERM/SIGINT |
| `DB_HOST`, `DB_PORT` | required | MySQL address (`terraform output db_host`, `db_port`) |
| `DB_USER`, `DB_PASSWORD` | required | The **CRUD** database user (read and write data, no schema changes) |
| `DB_NAME` | required | Database name |
| `DB_POOL_SIZE` | `10` | Connection pool size |
| `CACHE_DRIVER` | `REDIS_PROTOCOL` | Which client implementation the code uses. We run Valkey, which `REDIS_PROTOCOL` supports; the code itself is not Valkey-specific |
| `CACHE_HOST`, `CACHE_PORT` | required | Valkey address (`terraform output cache_host`, `cache_port`) |
| `CACHE_PASSWORD` | none | Optional cache password |

The app code only knows these variables, not whether the services are on Floci or AWS, .

## Graceful shutdown

On SIGTERM or SIGINT the API stops accepting connections, lets in-flight requests finish, closes the MySQL pool and the Valkey connection, then exits (exit code 143 for SIGTERM is expected). If draining exceeds `SHUTDOWN_TIMEOUT_MS` it exits with code 1. SIGKILL cannot be handled.

## Layout

Feature modules live in `src/<module>/` (controller, service, `dto/`, `enums/`, `interfaces/`). `src/config/` validates the environment, `src/datastore/` creates the MySQL and Valkey connections from `@datastore` (modules that need them import `DatastoreModule`), and `src/common/` holds app-wide shared code. See `.claude/CODE_STANDARDS.md`.
