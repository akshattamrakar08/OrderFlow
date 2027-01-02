# OrderFlow

An event-driven order processing backend. The API accepts an order and returns its ID immediately. Background workers then reserve inventory, take payment and confirm the order through messages. It is built to stay correct through duplicate messages, worker crashes, outages and last-item races.

Stack: NestJS 12, TypeScript 6, MySQL 8, Drizzle ORM, Liquibase, SQS, Valkey, Terraform, OpenTelemetry. Everything runs locally: AWS is emulated by [Floci](https://github.com/floci-io/floci), so no AWS account is needed.

## Status

| Piece                                                                                                                                                 | State         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `apps/api` with `/health` and `/health/ready` (checks MySQL and Valkey)                                                                               | Working       |
| MySQL schema (13 tables: identities, system users, customers, addresses, Liquibase) and Drizzle schema                                                | Working       |
| Terraform for MySQL, Valkey, SQS + DLQs on Floci                                                                                                      | Working       |
| DAOs for identities, customers, addresses and system users                                                                                            | Working       |
| Customer addresses API (`/customers/me/addresses`: add, list, get, update, delete)                                                                    | Working       |
| Inventory API (`/inventory`: add, list, details, update, remove) and its pages in the web app                                                         | Working       |
| Web app (Angular, mobile first; `apps/web`): register, sign in, profile, addresses                                                                    | Working       |
| Outbox publisher with order and payment emails (Gmail, EJS templates)                                                                                 | Working       |
| Inventory and payment workers                                                                                                                         | Not built yet |
| Orders API (`POST /orders`, `GET /orders/:id`), saved as `PENDING` with an outbox event                                                               | Working       |
| OpenTelemetry, Prometheus, Grafana, CI, tests                                                                                                         | Working       |
| Customer lifecycle: register, emailed one-time code to confirm, resend, login, refresh, logout, get, update, delete (Cognito, cookie sessions, HTTPS) | Working       |

## Project structure

```txt
orderflow/
├── apps/
│   └── api/                  NestJS REST API (today: /health and /health/ready)
├── datastore/                The data layer; apps import it only as `@datastore`
│   ├── schema/               Liquibase migrations (source of truth for the database)
│   ├── enums/                DB enums, independent of any ORM
│   ├── drizzle/              Drizzle ORM implementation (schema, row types, MySQL connection)
│   ├── cache/                Cache connection utility (code is engine-agnostic; we run Valkey)
│   └── index.ts              The single entry point apps use
├── utility/                  Code every app shares: BigInt, errors, HTTP error filter, shutdown, logging, telemetry (`@utility/<concern>`)
├── infrastructure/
│   └── terraform/            MySQL (RDS), Valkey (ElastiCache), SQS queues + DLQs
├── observability/            ADOT collector config, Prometheus config, Grafana provisioning and the dashboard
├── docker-compose.yml        Floci (default), plus `liquibase`, `api`, `prometheus`, `grafana` on demand
├── .claude/CODE_STANDARDS.md The coding standards for this project
├── .env.example              Environment variables (copy to .env)
├── package.json, tsconfig.json, nest-cli.json
└── .nvmrc                    Node 24
```

Planned, not created yet (see the standards): `apps/outbox-publisher`, `apps/inventory-worker`, `apps/payment-worker`, and shared `libs/` (`common`, `events`, `messaging`).

### What each part is for

| Part                       | Role                                                                                                                 |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `apps/api`                 | Receives requests. Will save an order and its outbox event in one transaction and return immediately.                |
| `datastore/schema`         | Liquibase changesets (`0001.changelog.sql`, ...). The only way the database schema changes.                          |
| `datastore/drizzle`        | Query layer. Hides the ORM so it can be replaced without touching apps.                                              |
| `infrastructure/terraform` | Creates every AWS-dependent resource. Moving from Floci to real AWS means changing Terraform variables only.         |
| Floci                      | One container that emulates AWS. It starts the real MySQL and Valkey containers itself when Terraform asks for them. |

## Prerequisites

- Node.js 24 (`nvm use`, or install from `.nvmrc`)
- Yarn 4 (`corepack enable`)
- Docker with Compose
- Terraform 1.6 or newer

## How to start

Run these from the repository root, in order.

1. Install dependencies and create your env file:

   ```bash
   yarn install
   cp .env.example .env
   ```

2. Start Floci (the local AWS):

   ```bash
   docker compose up -d
   ```

3. Create MySQL, Valkey and the queues:

   ```bash
   cd infrastructure/terraform && terraform init && terraform apply -var-file=floci.tfvars && cd ../..
   ```

4. Create the three database users (read-only, CRUD, alter) once, by hand as the admin user. The SQL is in [datastore/README.md](datastore/README.md#database-users). Floci forgets everything when it restarts, so repeat this after a reset.

5. Create the database tables (Liquibase runs as the alter user):

   ```bash
   docker compose run --rm liquibase
   ```

   Migrations are run manually and only on your machine. They are not part of `docker compose up` or CI.

6. Start the API (it loads `.env` and connects as the CRUD user):

   ```bash
   yarn start:api:dev
   curl http://localhost:3000/health/ready   # with HTTPS on (the .env.example default): curl -k https://localhost:3000/health/ready
   ```

   Or run it in a container instead:

   ```bash
   docker compose up -d --build api
   ```

### Where things listen locally

| Service                      | Address          |
| ---------------------------- | ---------------- |
| API                          | `localhost:3000` |
| Floci (AWS APIs, SQS queues) | `localhost:4566` |
| MySQL (database `orderflow`) | `localhost:7001` |
| Valkey (cache)               | `localhost:6379` |

## Observability

| Signal  | Path                                              | Where you see it                |
| ------- | ------------------------------------------------- | ------------------------------- |
| Metrics | API `/metrics` ← Prometheus                       | Grafana (Prometheus datasource) |
| Traces  | API → ADOT collector → **X-Ray**                  | Grafana (X-Ray datasource)      |
| Logs    | API (Pino) → ADOT collector → **CloudWatch Logs** | Grafana (CloudWatch datasource) |

X-Ray and CloudWatch Logs are AWS services that Floci provides locally, so **traces are stored inside Floci** (in memory: up to 10,000 traces, gone when Floci restarts). Moving to real AWS changes the collector's endpoint and credentials, not the apps.

```bash
docker compose up -d --build api adot prometheus grafana
```

| Tool           | Address                      | Notes                                                                                                                                                                                                                         |
| -------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grafana        | `http://localhost:3001`      | User `admin`, password `GRAFANA_ADMIN_PASSWORD` from `.env`. The **OrderFlow API** dashboard has request rate, latency and 5xx ratio (Prometheus), application logs (CloudWatch), the service map (X-Ray) and a trace viewer. |
| Prometheus     | `http://localhost:9090`      | Scrapes the API every 10 seconds.                                                                                                                                                                                             |
| ADOT collector | `localhost:4318` (OTLP/HTTP) | Receives traces and logs from the API.                                                                                                                                                                                        |

**Finding a request.** Every error response carries a `traceId`, and every log line has `traceId` and `spanId`. Paste the `traceId` into the **Trace id** box at the top of the dashboard to see that request's spans. The same id finds its log lines in the CloudWatch logs panel.

**Limitations with Floci** (real AWS does not have them):

- The X-Ray datasource's **Save & test** button reports an error, because Floci does not implement `GetGroups`. Queries work.
- The X-Ray **trace list** query crashes the Grafana plugin, because Floci's trace summaries are sparser than AWS's. Use the **service map**, or open a trace by id.
- Floci keeps traces and logs in memory only. After a Floci restart, run `terraform apply` again (it recreates the log group).

To run the API on your machine instead of in a container, set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318` and `METRICS_HOST=0.0.0.0` in `.env` (the second lets the Prometheus container scrape it).

## Stop and reset

```bash
docker compose down
```

Floci forgets everything when it stops. After starting it again, redo steps 3 and 4, and delete the stale Terraform state first:

```bash
rm -f infrastructure/terraform/terraform.tfstate*
```

If MySQL or Valkey containers named `floci-aws-...` are left over, remove them with `docker ps -a` and `docker rm -f`.

## Useful commands

| Command                                        | What it does                                                                                         |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `yarn start:api:dev`                           | Run the API in watch mode (loads `.env`)                                                             |
| `yarn start:api`                               | Run the API once (loads `.env`)                                                                      |
| `docker compose run --rm liquibase`            | Apply the database migrations (manual, local only)                                                   |
| `docker compose up -d --build api`             | Build and run the API container                                                                      |
| `docker compose up -d adot prometheus grafana` | The observability stack (see Observability)                                                          |
| `yarn build`                                   | Build the API into `dist/`                                                                           |
| `yarn typecheck:datastore`                     | Typecheck the data layer                                                                             |
| `yarn db:studio`                               | Browse the database as the read-only user                                                            |
| `yarn lint` / `yarn lint:fix`                  | Run ESLint (and auto-fix)                                                                            |
| `yarn format` / `yarn format:check`            | Run Prettier (write / check only)                                                                    |
| `yarn test`                                    | Unit and Supertest e2e tests. No infrastructure needed; this is what CI runs                         |
| `yarn test:integration`                        | Tests against the real local MySQL (needs Floci, Terraform, users and migrations done; loads `.env`) |
| `yarn typecheck`                               | Typecheck the whole project (apps, datastore, specs)                                                 |

## Commit checks

`yarn install` installs a Git pre-commit hook (Husky). On every commit it runs, for the staged code files only: ESLint with auto-fix, Prettier, a whole-project TypeScript check, and the Jest tests related to the changed `.ts` files. If any step fails, the commit is blocked until you fix it. Don't bypass it with `--no-verify`.

## More detail

- [API](apps/api/README.md)
- [Datastore and migrations](datastore/README.md)
- [Terraform and moving to AWS](infrastructure/terraform/README.md)
